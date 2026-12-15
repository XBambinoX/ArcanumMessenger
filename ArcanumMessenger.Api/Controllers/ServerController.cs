using Microsoft.AspNetCore.Mvc;
using ArcanumMessenger.Contracts;

namespace ArcanumMessenger.Controllers;

// Lets a client check that an address really is an Arcanum server before it
// connects, without an account - the desktop app's server screen asks this.
[ApiController]
[Route("api/server")]
public class ServerController : ControllerBase
{
    // Goes up by one whenever the API changes in a way an older client can't
    // handle. The desktop app ships its own copy of the web client, so it can
    // be older than the server it talks to and has to be able to tell.
    public const int Protocol = 1;

    [HttpGet]
    public ActionResult<ServerInfoResponse> Get() => new ServerInfoResponse("arcanum", Protocol);
}
