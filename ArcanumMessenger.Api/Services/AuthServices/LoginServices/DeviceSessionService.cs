using ArcanumMessenger.Contracts.Auth.Session;
using ArcanumMessenger.Data;
using ArcanumMessenger.Hubs;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace ArcanumMessenger.Services.AuthServices.LoginServices;

// The account's signed-in devices, for the device list in the settings.
// A device's session gets a new row on every refresh (TokenIssuanceService),
// linked from the old one by ReplacedBySessionId - so the id the list showed
// may have moved on by the time it's ended, and ending follows that chain to
// the row that's live now.
public class DeviceSessionService(AppDbContext db, IHubContext<ChatHub, IChatClient> hub)
{
    public async Task<IReadOnlyList<DeviceSessionDto>> ListAsync(
        Guid userId, string? currentRefreshToken, CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        var currentHash = HashOrNull(currentRefreshToken);

        var sessions = await db.Sessions.AsNoTracking()
            .Where(s => s.UserId == userId && s.RevokedAt == null && s.ExpiresAt > now)
            .OrderByDescending(s => s.LastUsedAt)
            .Select(s => new { s.Id, s.DeviceName, s.LastUsedAt, s.RefreshTokenHash })
            .ToListAsync(ct);

        return sessions
            .Select(s => new DeviceSessionDto(s.Id, s.DeviceName, s.LastUsedAt, s.RefreshTokenHash == currentHash))
            .ToList();
    }

    // null when ended; otherwise "not_found" (already ended, or never this
    // account's) or "current_session" (that's signing out, not this).
    public async Task<string?> EndAsync(
        Guid userId, Guid sessionId, string? currentRefreshToken, CancellationToken ct)
    {
        var currentHash = HashOrNull(currentRefreshToken);

        // A second try only if the device refreshed right in between.
        for (var attempt = 0; attempt < 2; attempt++)
        {
            var now = DateTime.UtcNow;
            var rows = await db.Sessions.AsNoTracking()
                .Where(s => s.UserId == userId)
                .Select(s => new { s.Id, s.ReplacedBySessionId, s.RevokedAt, s.ExpiresAt, s.RefreshTokenHash })
                .ToDictionaryAsync(s => s.Id, ct);

            if (!rows.TryGetValue(sessionId, out var row))
                return "not_found";
            // Ended rows are deleted an hour on (SessionCleanupService), so
            // the chain can't loop or run long; the cap is only a guard.
            for (var hops = 0; row.RevokedAt is not null && row.ReplacedBySessionId is { } next && hops < rows.Count; hops++)
            {
                if (!rows.TryGetValue(next, out var successor))
                    break;
                row = successor;
            }

            if (row.RevokedAt is not null || row.ExpiresAt <= now)
                return "not_found";
            if (row.RefreshTokenHash == currentHash)
                return "current_session";

            var liveId = row.Id;
            var ended = await db.Sessions
                .Where(s => s.Id == liveId && s.RevokedAt == null)
                .ExecuteUpdateAsync(s => s.SetProperty(x => x.RevokedAt, now), ct);
            if (ended == 1)
            {
                await NotifyAsync(userId);
                return null;
            }
        }

        return "not_found";
    }

    // Every session of the account but the one asking. 0 without a refresh
    // cookie to tell which one that is - rather than end the caller's own.
    public async Task<int> EndOthersAsync(Guid userId, string? currentRefreshToken, CancellationToken ct)
    {
        var currentHash = HashOrNull(currentRefreshToken);
        if (currentHash is null)
            return 0;

        var now = DateTime.UtcNow;
        var ended = await db.Sessions
            .Where(s => s.UserId == userId && s.RevokedAt == null && s.RefreshTokenHash != currentHash)
            .ExecuteUpdateAsync(s => s.SetProperty(x => x.RevokedAt, now), ct);

        if (ended > 0)
            await NotifyAsync(userId);
        return ended;
    }

    // The ended device's access token still works for a few minutes, but its
    // next refresh fails - telling the account's open devices to refresh now
    // signs an ended one out at once, if it's online.
    public Task NotifyAsync(Guid userId) => hub.Clients.User(userId.ToString()).SessionsChanged();

    private static string? HashOrNull(string? refreshToken) =>
        string.IsNullOrEmpty(refreshToken) ? null : RefreshTokenHasher.Hash(refreshToken);
}
