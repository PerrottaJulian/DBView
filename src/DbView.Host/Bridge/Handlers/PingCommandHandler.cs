using System.Reflection;
using System.Runtime.InteropServices;
using System.Text.Json;
using DbView.Core.Bridge;

namespace DbView.Host.Bridge.Handlers;

/// <summary>
/// Diagnostic handler answering <c>host.ping</c> requests with host metadata.
/// </summary>
public sealed class PingCommandHandler : IBridgeCommandHandler
{
    private const int MaxNoteLength = 200;

    public string CommandType => BridgeMessageTypes.HostPing;

    public Task<BridgeCommandResult> HandleAsync(
        BridgeEnvelope request,
        BridgeRequestContext context,
        CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();

        string? echo = null;
        if (request.Payload is { ValueKind: JsonValueKind.Object } payloadElement)
        {
            var ping = payloadElement.Deserialize<PingPayload>(BridgeJsonOptions.Default);
            if (!string.IsNullOrWhiteSpace(ping?.Note))
            {
                var trimmed = ping.Note.Trim();
                echo = trimmed.Length <= MaxNoteLength
                    ? trimmed
                    : trimmed[..MaxNoteLength];
            }
        }

        var hostVersion = typeof(PingCommandHandler).Assembly
            .GetName()
            .Version?
            .ToString(3) ?? "0.1.0";

        var pong = new PongPayload(
            Message: "Conexión verificada con el host de DbView.",
            ProtocolVersion: BridgeProtocol.CurrentVersion,
            HostVersion: hostVersion,
            Runtime: RuntimeInformation.FrameworkDescription,
            ServerTimestampUtc: DateTimeOffset.UtcNow.ToString("O"),
            Echo: echo);

        return Task.FromResult(BridgeCommandResult.Success(BridgeMessageTypes.HostPong, pong));
    }
}
