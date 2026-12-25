namespace ArcanumMessenger.Contracts.Auth.Session;

public record MeResponse(bool Success, string? UserId);
public record RefreshResponse(bool Success, string? Reason = null);
// A signed-in device, for the device list in the settings. DeviceName is
// the User-Agent it signed in with; the client turns it into a label.
public record DeviceSessionDto(Guid Id, string? DeviceName, DateTime LastUsedAt, bool IsCurrent);
public record DeviceSessionsResponse(bool Success, IReadOnlyList<DeviceSessionDto> Sessions);
public record EndSessionResponse(bool Success, string? Reason = null);
public record EndOtherSessionsResponse(bool Success, int Ended);
