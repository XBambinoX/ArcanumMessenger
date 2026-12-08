using System.Text.Json;

namespace ArcanumMessenger.Installer;

// The machine as Tailscale sees it. Name is its MagicDNS name, without the trailing dot.
sealed record TailscaleNode(string Name, bool HttpsEnabled, IReadOnlyList<string> Ips);

// `tailscale serve` puts a Let's Encrypt certificate for the machine's MagicDNS name in front of
// nginx and renews it on its own, so every device in the tailnet trusts Arcanum without
// installing its CA. Only on Linux for now - that's where it has been tried.
//
// It only catches connections that come in over Tailscale. On the server itself the same name
// goes straight to nginx, which is why the CA's certificate carries the name too.
static class Tailscale
{
    // nginx keeps its own certificate; serve doesn't need to trust it
    const string Target = "https+insecure://127.0.0.1:443";

    public static bool CanServe => OperatingSystem.IsLinux();

    // Null unless Tailscale is installed, connected and has MagicDNS on.
    public static async Task<TailscaleNode?> Detect()
    {
        if (!Shell.Exists("tailscale")) return null;
        var (code, json, _) = await Shell.Capture("tailscale", "status", "--json");
        if (code != 0) return null;
        try
        {
            using var doc = JsonDocument.Parse(json);
            var root = doc.RootElement;
            if (root.GetProperty("BackendState").GetString() != "Running") return null;
            if (!root.TryGetProperty("CurrentTailnet", out var tailnet) || tailnet.ValueKind != JsonValueKind.Object
                || !tailnet.GetProperty("MagicDNSEnabled").GetBoolean()) return null;

            var self = root.GetProperty("Self");
            var name = self.GetProperty("DNSName").GetString()?.TrimEnd('.');
            if (string.IsNullOrEmpty(name)) return null;

            var https = root.TryGetProperty("CertDomains", out var domains) && domains.ValueKind == JsonValueKind.Array
                && domains.EnumerateArray().Any(d => string.Equals(d.GetString(), name, StringComparison.OrdinalIgnoreCase));
            var ips = self.TryGetProperty("TailscaleIPs", out var list) && list.ValueKind == JsonValueKind.Array
                ? list.EnumerateArray().Select(ip => ip.GetString() ?? "").Where(ip => ip.Length > 0).ToList()
                : [];
            return new TailscaleNode(name, https, ips);
        }
        catch (Exception e) when (e is JsonException or KeyNotFoundException or InvalidOperationException)
        {
            return null;
        }
    }

    // Where serve sends https://<name>/ now - null when it doesn't serve that at all.
    static async Task<string?> ServeTarget(TailscaleNode node)
    {
        var (code, json, _) = await Shell.Capture("tailscale", "serve", "status", "--json");
        if (code != 0) return null;
        try
        {
            using var doc = JsonDocument.Parse(json);
            if (!doc.RootElement.TryGetProperty("TCP", out var tcp) || !tcp.TryGetProperty("443", out _)) return null;
            if (doc.RootElement.TryGetProperty("Web", out var web)
                && web.TryGetProperty($"{node.Name}:443", out var site)
                && site.TryGetProperty("Handlers", out var handlers)
                && handlers.TryGetProperty("/", out var root)
                && root.TryGetProperty("Proxy", out var proxy))
                return proxy.GetString();
            return "something else"; // port 443 is taken, by a TCP forward or another path
        }
        catch (Exception e) when (e is JsonException or InvalidOperationException)
        {
            return null;
        }
    }

    // The node, if serve already sends its name to Arcanum.
    public static async Task<TailscaleNode?> Serving()
    {
        if (!CanServe || await Detect() is not { } node) return null;
        return await ServeTarget(node) == Target ? node : null;
    }

    public static async Task Setup(EnvFile env, string rerun)
    {
        if (!CanServe || env["TAILSCALE_HTTPS"] == "off" || await Detect() is not { } node) return;

        Ui.Section("Tailscale HTTPS");
        var address = $"https://{node.Name}/";
        var current = await ServeTarget(node);
        if (current == Target)
        {
            Ui.Ok($"{address} - every device in your tailnet trusts its certificate");
            return;
        }
        if (current != null)
        {
            Ui.Warn($"Tailscale already serves something else on port 443 ({current}) - leaving it alone");
            return;
        }
        if (!node.HttpsEnabled)
        {
            Ui.Note("Tailscale can give Arcanum a certificate every device in your tailnet trusts, with no CA to install.");
            Ui.Note($"Turn on HTTPS Certificates at https://login.tailscale.com/admin/dns, then run: {rerun} update");
            return;
        }

        Ui.Note("Tailscale gets a Let's Encrypt certificate for this machine's name and renews it by itself,");
        Ui.Note("so no device in your tailnet has to install Arcanum's CA. The name gets listed in public");
        Ui.Note("certificate logs; the server stays reachable only from your tailnet.");
        if (!Ui.Confirm($"Serve Arcanum at {address}?", true))
        {
            env.Add("TAILSCALE_HTTPS", "off");
            Ui.Note($"To be asked again, delete TAILSCALE_HTTPS from {Paths.Env}.");
            return;
        }

        if (!Environment.IsPrivilegedProcess) Ui.Note("This needs sudo, so it may ask for your password.");
        Shell.RunAsRoot("tailscale", "serve", "--bg", Target);
        if (await ServeTarget(node) == Target)
            Ui.Ok($"{address} - the first visit takes a few seconds while Tailscale gets the certificate");
        else
            Ui.Warn($"Tailscale didn't take it - see above. Retry with: {rerun} update");
    }

    public static async Task Remove()
    {
        if (await Serving() == null) return;
        if (Shell.RunAsRoot("tailscale", "serve", "--https=443", "off") == 0) Ui.Ok("Tailscale no longer serves Arcanum");
    }
}
