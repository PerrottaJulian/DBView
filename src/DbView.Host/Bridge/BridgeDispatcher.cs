using System.Text.Json;
using DbView.Core.Bridge;
using DbView.Core.Schema;
using DbView.Host.Security;

namespace DbView.Host.Bridge;

/// <summary>
/// Validates incoming JSON bridge messages and routes allowlisted commands to their handlers.
/// </summary>
public sealed class BridgeDispatcher
{
    private readonly BridgeOriginPolicy _originPolicy;
    private readonly Dictionary<string, IBridgeCommandHandler> _handlers;

    public BridgeDispatcher(
        BridgeOriginPolicy originPolicy,
        IEnumerable<IBridgeCommandHandler> handlers)
    {
        ArgumentNullException.ThrowIfNull(originPolicy);
        ArgumentNullException.ThrowIfNull(handlers);

        _originPolicy = originPolicy;
        _handlers = new Dictionary<string, IBridgeCommandHandler>(StringComparer.Ordinal);

        foreach (var handler in handlers)
        {
            ArgumentNullException.ThrowIfNull(handler);
            ArgumentException.ThrowIfNullOrWhiteSpace(handler.CommandType);

            if (!_handlers.TryAdd(handler.CommandType, handler))
            {
                throw new ArgumentException(
                    $"Duplicate bridge command handler registered for '{handler.CommandType}'.",
                    nameof(handlers));
            }
        }
    }

    /// <summary>
    /// Processes a raw JSON message from WebView2 and returns the serialized JSON response,
    /// or <see langword="null"/> when the sender origin is untrusted.
    /// </summary>
    public Task<string?> DispatchAsync(
        string? sourceUri,
        string rawJson,
        CancellationToken cancellationToken) =>
        DispatchAsync(sourceUri, rawJson, BridgeRequestContext.Empty, cancellationToken);

    /// <summary>
    /// Processes a raw JSON message from WebView2 with host-verified request context
    /// (such as dropped file paths extracted from <c>CoreWebView2File</c> objects).
    /// </summary>
    public async Task<string?> DispatchAsync(
        string? sourceUri,
        string rawJson,
        BridgeRequestContext context,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(context);

        if (!_originPolicy.IsAllowedMessageSource(sourceUri))
        {
            return null;
        }

        if (string.IsNullOrWhiteSpace(rawJson))
        {
            return SerializeError(
                string.Empty,
                BridgeErrorCodes.InvalidJson,
                "El mensaje recibido está vacío o no tiene formato JSON válido.");
        }

        BridgeEnvelope? envelope;
        try
        {
            envelope = JsonSerializer.Deserialize<BridgeEnvelope>(rawJson, BridgeJsonOptions.Default);
        }
        catch (JsonException)
        {
            return SerializeError(
                string.Empty,
                BridgeErrorCodes.InvalidJson,
                "El mensaje JSON recibido no pudo interpretarse.");
        }

        if (envelope is null)
        {
            return SerializeError(
                string.Empty,
                BridgeErrorCodes.InvalidEnvelope,
                "El mensaje recibido no contiene un sobre válido.");
        }

        var correlationId = envelope.Id ?? string.Empty;

        if (!string.Equals(envelope.ProtocolVersion, BridgeProtocol.CurrentVersion, StringComparison.Ordinal))
        {
            return SerializeError(
                correlationId,
                BridgeErrorCodes.UnsupportedProtocolVersion,
                "La versión del protocolo de comunicación no es compatible con este host.");
        }

        if (!string.Equals(envelope.Kind, BridgeMessageKinds.Request, StringComparison.Ordinal)
            || string.IsNullOrWhiteSpace(envelope.Id)
            || string.IsNullOrWhiteSpace(envelope.Type))
        {
            return SerializeError(
                correlationId,
                BridgeErrorCodes.InvalidEnvelope,
                "La estructura de la solicitud es inválida.");
        }

        if (!_handlers.TryGetValue(envelope.Type, out var handler))
        {
            return SerializeError(
                envelope.Id,
                BridgeErrorCodes.UnknownCommand,
                "El comando solicitado no está soportado por esta versión de DbView.");
        }

        try
        {
            var result = await handler.HandleAsync(envelope, context, cancellationToken).ConfigureAwait(false);
            var response = result.IsSuccess
                ? new BridgeEnvelope(
                    BridgeProtocol.CurrentVersion,
                    envelope.Id,
                    BridgeMessageKinds.Response,
                    result.ResponseType,
                    Payload: result.Payload)
                : new BridgeEnvelope(
                    BridgeProtocol.CurrentVersion,
                    envelope.Id,
                    BridgeMessageKinds.Response,
                    BridgeMessageTypes.HostError,
                    Error: result.Error);

            return JsonSerializer.Serialize(response, BridgeJsonOptions.Default);
        }
        catch (SchemaProviderException ex)
        {
            return SerializeError(envelope.Id, ex.ErrorCode, ex.Message);
        }
        catch (OperationCanceledException)
        {
            return SerializeError(
                envelope.Id,
                BridgeErrorCodes.Cancelled,
                "La operación fue cancelada.");
        }
        catch (Exception)
        {
            return SerializeError(
                envelope.Id,
                BridgeErrorCodes.InternalError,
                "Ocurrió un error interno al procesar la solicitud.");
        }
    }

    private static string SerializeError(string correlationId, string code, string userMessage)
    {
        var envelope = new BridgeEnvelope(
            BridgeProtocol.CurrentVersion,
            correlationId,
            BridgeMessageKinds.Response,
            BridgeMessageTypes.HostError,
            Error: new BridgeError(code, userMessage));

        return JsonSerializer.Serialize(envelope, BridgeJsonOptions.Default);
    }
}
