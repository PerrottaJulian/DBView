using DbView.Core.Bridge;

namespace DbView.Core.Schema;

/// <summary>
/// Controlled exception raised by schema providers with a machine-readable code
/// and a user-facing message safe to surface through the UI bridge.
/// </summary>
public sealed class SchemaProviderException : Exception
{
    public SchemaProviderException()
        : base("No se pudo leer el esquema de la base de datos.")
    {
        ErrorCode = BridgeErrorCodes.InternalError;
    }

    public SchemaProviderException(string message)
        : base(message)
    {
        ErrorCode = BridgeErrorCodes.InternalError;
    }

    public SchemaProviderException(string message, Exception? innerException)
        : base(message, innerException)
    {
        ErrorCode = BridgeErrorCodes.InternalError;
    }

    public SchemaProviderException(string errorCode, string message)
        : base(message)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(errorCode);
        ErrorCode = errorCode;
    }

    public SchemaProviderException(string errorCode, string message, Exception? innerException)
        : base(message, innerException)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(errorCode);
        ErrorCode = errorCode;
    }

    public string ErrorCode { get; }
}
