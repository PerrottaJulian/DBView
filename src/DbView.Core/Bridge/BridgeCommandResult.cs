using System.Text.Json;

namespace DbView.Core.Bridge;

/// <summary>
/// Represents the typed outcome of executing a bridge command handler.
/// </summary>
public sealed class BridgeCommandResult
{
    private BridgeCommandResult(
        bool isSuccess,
        string responseType,
        JsonElement? payload,
        BridgeError? error)
    {
        IsSuccess = isSuccess;
        ResponseType = responseType;
        Payload = payload;
        Error = error;
    }

    public bool IsSuccess { get; }

    public string ResponseType { get; }

    public JsonElement? Payload { get; }

    public BridgeError? Error { get; }

    /// <summary>
    /// Creates a successful command result with an optional typed payload serialized using <see cref="BridgeJsonOptions.Default"/>.
    /// </summary>
    public static BridgeCommandResult Success(string responseType, object? payload = null)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(responseType);

        JsonElement? payloadElement = payload is null
            ? null
            : JsonSerializer.SerializeToElement(payload, BridgeJsonOptions.Default);

        return new BridgeCommandResult(true, responseType, payloadElement, null);
    }

    /// <summary>
    /// Creates a controlled failure result mapped to <c>host.error</c>.
    /// </summary>
    public static BridgeCommandResult Failure(string errorCode, string userMessage)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(errorCode);
        ArgumentException.ThrowIfNullOrWhiteSpace(userMessage);

        return new BridgeCommandResult(
            false,
            BridgeMessageTypes.HostError,
            null,
            new BridgeError(errorCode, userMessage));
    }
}
