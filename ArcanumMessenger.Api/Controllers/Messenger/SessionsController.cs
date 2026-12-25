using ArcanumMessenger.Contracts.Auth.Session;
using ArcanumMessenger.Services.AuthServices.LoginServices;
using Microsoft.AspNetCore.Mvc;

namespace ArcanumMessenger.Controllers.Messenger;

// The device list in the settings: every signed-in device of the account,
// and ending any of them but the one asking (that one signs out instead).
[Route("api/sessions")]
public class SessionsController(DeviceSessionService sessions) : MessengerControllerBase
{
    [HttpGet]
    public async Task<ActionResult<DeviceSessionsResponse>> List(CancellationToken ct)
    {
        if (!TryGetUserId(out var userId))
            return Unauthorized();

        return Ok(new DeviceSessionsResponse(true, await sessions.ListAsync(userId, RefreshToken(), ct)));
    }

    [HttpDelete("{sessionId:guid}")]
    public async Task<ActionResult<EndSessionResponse>> End(Guid sessionId, CancellationToken ct)
    {
        if (!TryGetUserId(out var userId))
            return Unauthorized();

        return await sessions.EndAsync(userId, sessionId, RefreshToken(), ct) switch
        {
            null => Ok(new EndSessionResponse(true)),
            "current_session" => BadRequest(new EndSessionResponse(false, "current_session")),
            var reason => NotFound(new EndSessionResponse(false, reason)),
        };
    }

    [HttpPost("end-others")]
    public async Task<ActionResult<EndOtherSessionsResponse>> EndOthers(CancellationToken ct)
    {
        if (!TryGetUserId(out var userId))
            return Unauthorized();

        return Ok(new EndOtherSessionsResponse(true, await sessions.EndOthersAsync(userId, RefreshToken(), ct)));
    }

    private string? RefreshToken() =>
        Request.Cookies.TryGetValue("refresh_token", out var token) ? token : null;
}
