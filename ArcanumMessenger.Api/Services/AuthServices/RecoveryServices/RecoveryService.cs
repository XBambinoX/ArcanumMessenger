using ArcanumMessenger.Data;
using ArcanumMessenger.Services.AuthServices.LoginServices;
using Microsoft.EntityFrameworkCore;

namespace ArcanumMessenger.Services.AuthServices.RecoveryServices;

public class RecoveryService(
    AppDbContext db, RecoverySessionService recoverySession, EmailHasher emailHasher, DeviceSessionService deviceSessions)
{
    private const int AttemptsLimit = 3;
    private const int AuthKeySize = 32;
    private const int KdfSaltSize = 16;
    private const int EcdhPublicKeySize = 65; // uncompressed P-256 point
    private const int WrappedPrivateKeyMaxSize = 512;

    public async Task<(RecoveryResult Result, string? SessionId)> StartAsync(CancellationToken ct)
    {
        var sessionId = await recoverySession.CreateAsync(ct);
        return (RecoveryResult.Ok(), sessionId);
    }

    public async Task<RecoveryResult> VerifyAsync(string sessionId, string email, string phraseAuth, CancellationToken ct)
    {
        var session = await recoverySession.GetAsync(sessionId, ct);
        if (session is null)
            return RecoveryResult.Fail("session_expired");

        if (session.Step != 0)
            return RecoveryResult.Fail("invalid_step");

        if (session.Attempts >= AttemptsLimit)
            return RecoveryResult.Fail("too_many_attempts");

        session.Attempts++;

        const string genericError = "invalid_credentials";

        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(phraseAuth) ||
            !PasswordHasher.IsHexOfLength(phraseAuth, 64))
        {
            await recoverySession.UpdateAsync(sessionId, session, ct);
            return RecoveryResult.Fail(genericError);
        }

        var emailHash = emailHasher.Hash(email);

        var user = await db.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.EmailHash == emailHash && !u.IsDeleted, ct);

        if (user is null)
        {
            PasswordHasher.Verify(phraseAuth, PasswordHasher.DummyPasswordHash);
            await recoverySession.UpdateAsync(sessionId, session, ct);
            return RecoveryResult.Fail(genericError);
        }

        var phraseMatches =
            PasswordHasher.Verify(phraseAuth, user.RecoveryPhrase1Hash) ||
            PasswordHasher.Verify(phraseAuth, user.RecoveryPhrase2Hash);

        if (!phraseMatches)
        {
            await recoverySession.UpdateAsync(sessionId, session, ct);
            return RecoveryResult.Fail(genericError);
        }

        session.UserId = user.Id;
        session.Step = 1;
        await recoverySession.UpdateAsync(sessionId, session, ct);

        return RecoveryResult.Ok();
    }

    public async Task<RecoveryResult> ResetPasswordAsync(
        string sessionId, string authKey, string kdfSalt,
        string ecdhPublicKey, string wrappedEcdhPrivateKey, CancellationToken ct)
    {
        var session = await recoverySession.GetAsync(sessionId, ct);
        if (session is null)
            return RecoveryResult.Fail("session_expired");

        if (session.Step != 1)
            return RecoveryResult.Fail("invalid_step");

        if (!PasswordHasher.IsBase64OfLength(authKey, AuthKeySize) ||
            !PasswordHasher.IsBase64OfLength(kdfSalt, KdfSaltSize))
            return RecoveryResult.Fail("invalid_key_format");

        if (!PasswordHasher.IsBase64OfLength(ecdhPublicKey, EcdhPublicKeySize) ||
            !PasswordHasher.IsBase64OfMaxLength(wrappedEcdhPrivateKey, WrappedPrivateKeyMaxSize))
            return RecoveryResult.Fail("invalid_key_format");

        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == session.UserId && !u.IsDeleted, ct);
        if (user is null)
            return RecoveryResult.Fail("session_expired");

        user.PasswordHash = PasswordHasher.Hash(authKey);
        user.KdfSalt = kdfSalt;
        user.EcdhPublicKey = ecdhPublicKey;
        user.WrappedEcdhPrivateKey = wrappedEcdhPrivateKey;

        // This user's old identity keypair is gone, so every chat's wrapped
        // copy of its symmetric key that was sealed to the old public key is
        // now permanently unreadable garbage - null it out rather than leave
        // it around to be mistaken for valid. Some other member's client
        // re-seals it to the new public key next time they open the chat
        // (self-heal, see the chats key-distribution flow); a single-member
        // chat (Saved Messages) has nobody else to do that, so it stays
        // unreadable - an accepted trade-off of skipping recovery-phrase key
        // backup.
        await db.ChatMembers.Where(cm => cm.UserId == user.Id)
            .ExecuteUpdateAsync(s => s.SetProperty(cm => cm.WrappedChatKey, (string?)null), ct);

        // Recovering is what you do when a device is lost or stolen, so no
        // device stays signed in: each signs in again with the new password.
        var now = DateTime.UtcNow;
        await db.Sessions.Where(s => s.UserId == user.Id && s.RevokedAt == null)
            .ExecuteUpdateAsync(s => s.SetProperty(x => x.RevokedAt, now), ct);

        await db.SaveChangesAsync(ct);
        await recoverySession.DeleteAsync(sessionId, ct);
        // The devices that are online sign out now, not at their next refresh.
        await deviceSessions.NotifyAsync(user.Id);

        return RecoveryResult.Ok();
    }
}