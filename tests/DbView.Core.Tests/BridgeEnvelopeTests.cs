using System.Text.Json;
using DbView.Core.Bridge;
using Xunit;

namespace DbView.Core.Tests;

public sealed class BridgeEnvelopeTests
{
    [Fact]
    public void Serialize_UsesCamelCaseAndOmitsNullProperties()
    {
        var envelope = new BridgeEnvelope(
            ProtocolVersion: BridgeProtocol.CurrentVersion,
            Id: "req-123",
            Kind: BridgeMessageKinds.Request,
            Type: BridgeMessageTypes.HostPing);

        var json = JsonSerializer.Serialize(envelope, BridgeJsonOptions.Default);

        Assert.Contains("\"protocolVersion\":\"1.0\"", json, StringComparison.Ordinal);
        Assert.Contains("\"id\":\"req-123\"", json, StringComparison.Ordinal);
        Assert.Contains("\"kind\":\"request\"", json, StringComparison.Ordinal);
        Assert.Contains("\"type\":\"host.ping\"", json, StringComparison.Ordinal);
        Assert.DoesNotContain("\"payload\"", json, StringComparison.Ordinal);
        Assert.DoesNotContain("\"error\"", json, StringComparison.Ordinal);
    }

    [Fact]
    public void CommandResult_SuccessAndFailure_ProduceExpectedShapes()
    {
        var success = BridgeCommandResult.Success(
            BridgeMessageTypes.HostPong,
            new PongPayload(
                "OK",
                BridgeProtocol.CurrentVersion,
                "0.1.0",
                ".NET 10",
                "2026-12-04T00:00:00Z",
                "note"));

        Assert.True(success.IsSuccess);
        Assert.Equal(BridgeMessageTypes.HostPong, success.ResponseType);
        Assert.NotNull(success.Payload);
        Assert.Null(success.Error);

        var failure = BridgeCommandResult.Failure(BridgeErrorCodes.UnknownCommand, "No soportado.");
        Assert.False(failure.IsSuccess);
        Assert.Equal(BridgeMessageTypes.HostError, failure.ResponseType);
        Assert.Null(failure.Payload);
        Assert.Equal(BridgeErrorCodes.UnknownCommand, failure.Error?.Code);
    }
}
