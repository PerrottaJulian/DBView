using System.Text.Json;
using System.Text.Json.Serialization;

namespace DbView.Core.Bridge;

/// <summary>
/// Shared JSON serializer configuration for the v1 bridge protocol.
/// </summary>
public static class BridgeJsonOptions
{
    public static JsonSerializerOptions Default { get; } = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = false,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        WriteIndented = false,
        Converters =
        {
            new JsonStringEnumConverter(JsonNamingPolicy.CamelCase),
        },
    };
}
