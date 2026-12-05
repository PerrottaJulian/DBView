using System.Text.Json;

namespace DbView.Core.Bridge;

/// <summary>
/// Root message envelope exchanged between the desktop host and the React UI.
/// </summary>
public sealed record BridgeEnvelope(
    string ProtocolVersion,
    string Id,
    string Kind,
    string Type,
    JsonElement? Payload = null,
    BridgeError? Error = null);

/// <summary>
/// Structured error payload safe for display to end users without leaking internals.
/// </summary>
public sealed record BridgeError(string Code, string Message);

/// <summary>
/// Request payload for the diagnostic <c>host.ping</c> command.
/// </summary>
public sealed record PingPayload(string? ClientTimestampUtc = null, string? Note = null);

/// <summary>
/// Response payload for the diagnostic <c>host.pong</c> command.
/// </summary>
public sealed record PongPayload(
    string Message,
    string ProtocolVersion,
    string HostVersion,
    string Runtime,
    string ServerTimestampUtc,
    string? Echo = null);
