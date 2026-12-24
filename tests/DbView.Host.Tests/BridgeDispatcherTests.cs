using System.Text.Json;
using DbView.Core.Bridge;
using DbView.Core.Schema;
using DbView.Host.Bridge;
using DbView.Host.Bridge.Handlers;
using DbView.Host.Security;
using Xunit;

namespace DbView.Host.Tests;

public sealed class BridgeDispatcherTests
{
    private static BridgeDispatcher CreateDefaultDispatcher() =>
        new(new BridgeOriginPolicy(), [new PingCommandHandler()]);

    [Fact]
    public async Task DispatchAsync_ValidPing_ReturnsPongWithMatchingIdAndTrimmedEcho()
    {
        var dispatcher = CreateDefaultDispatcher();
        var longNote = new string('a', 250);
        var requestJson = JsonSerializer.Serialize(
            new BridgeEnvelope(
                BridgeProtocol.CurrentVersion,
                "corr-1",
                BridgeMessageKinds.Request,
                BridgeMessageTypes.HostPing,
                JsonSerializer.SerializeToElement(new PingPayload("2026-12-04T00:00:00Z", longNote), BridgeJsonOptions.Default)),
            BridgeJsonOptions.Default);

        var responseJson = await dispatcher.DispatchAsync(
            "https://app.local/index.html",
            requestJson,
            CancellationToken.None);

        Assert.NotNull(responseJson);
        var response = JsonSerializer.Deserialize<BridgeEnvelope>(responseJson!, BridgeJsonOptions.Default);
        Assert.NotNull(response);
        Assert.Equal("corr-1", response!.Id);
        Assert.Equal(BridgeMessageKinds.Response, response.Kind);
        Assert.Equal(BridgeMessageTypes.HostPong, response.Type);
        Assert.Null(response.Error);
        Assert.NotNull(response.Payload);

        var pong = response.Payload!.Value.Deserialize<PongPayload>(BridgeJsonOptions.Default);
        Assert.NotNull(pong);
        Assert.Equal(BridgeProtocol.CurrentVersion, pong!.ProtocolVersion);
        Assert.Equal(200, pong.Echo?.Length);
        Assert.False(string.IsNullOrWhiteSpace(pong.Runtime));
    }

    [Fact]
    public async Task DispatchAsync_UntrustedOrigin_ReturnsNullWithoutInvokingHandlers()
    {
        var spyHandler = new SpyHandler("host.ping");
        var dispatcher = new BridgeDispatcher(new BridgeOriginPolicy(), [spyHandler]);
        const string requestJson = """{"protocolVersion":"1.0","id":"1","kind":"request","type":"host.ping"}""";

        var result = await dispatcher.DispatchAsync("https://evil.example/index.html", requestJson, CancellationToken.None);

        Assert.Null(result);
        Assert.False(spyHandler.WasInvoked);
    }

    [Fact]
    public async Task DispatchAsync_MalformedJson_ReturnsInvalidJsonError()
    {
        var dispatcher = CreateDefaultDispatcher();

        var responseJson = await dispatcher.DispatchAsync("https://app.local/index.html", "{not-json", CancellationToken.None);

        var error = DeserializeError(responseJson);
        Assert.Equal(BridgeErrorCodes.InvalidJson, error.Code);
    }

    [Fact]
    public async Task DispatchAsync_UnsupportedVersion_ReturnsUnsupportedProtocolVersionError()
    {
        var dispatcher = CreateDefaultDispatcher();
        const string requestJson = """{"protocolVersion":"2.0","id":"42","kind":"request","type":"host.ping"}""";

        var responseJson = await dispatcher.DispatchAsync("https://app.local/index.html", requestJson, CancellationToken.None);

        var envelope = JsonSerializer.Deserialize<BridgeEnvelope>(responseJson!, BridgeJsonOptions.Default)!;
        Assert.Equal("42", envelope.Id);
        Assert.Equal(BridgeErrorCodes.UnsupportedProtocolVersion, envelope.Error?.Code);
    }

    [Theory]
    [InlineData("""{"protocolVersion":"1.0","id":"1","kind":"event","type":"host.ping"}""")]
    [InlineData("""{"protocolVersion":"1.0","id":"","kind":"request","type":"host.ping"}""")]
    [InlineData("""{"protocolVersion":"1.0","id":"1","kind":"request","type":""}""")]
    public async Task DispatchAsync_InvalidEnvelope_ReturnsInvalidEnvelopeError(string requestJson)
    {
        var dispatcher = CreateDefaultDispatcher();

        var responseJson = await dispatcher.DispatchAsync("https://app.local/index.html", requestJson, CancellationToken.None);

        var error = DeserializeError(responseJson);
        Assert.Equal(BridgeErrorCodes.InvalidEnvelope, error.Code);
    }

    [Fact]
    public async Task DispatchAsync_UnknownCommand_ReturnsUnknownCommandError()
    {
        var dispatcher = CreateDefaultDispatcher();
        const string requestJson = """{"protocolVersion":"1.0","id":"99","kind":"request","type":"fs.readFile"}""";

        var responseJson = await dispatcher.DispatchAsync("https://app.local/index.html", requestJson, CancellationToken.None);

        var error = DeserializeError(responseJson);
        Assert.Equal(BridgeErrorCodes.UnknownCommand, error.Code);
    }

    [Fact]
    public async Task DispatchAsync_ThrowingHandler_DoesNotLeakInternalExceptionDetails()
    {
        var dispatcher = new BridgeDispatcher(
            new BridgeOriginPolicy(),
            [new ThrowingHandler("host.boom", new InvalidOperationException("SECRET_CONNECTION_STRING_LEAK"))]);

        const string requestJson = """{"protocolVersion":"1.0","id":"55","kind":"request","type":"host.boom"}""";
        var responseJson = await dispatcher.DispatchAsync("https://app.local/index.html", requestJson, CancellationToken.None);

        Assert.NotNull(responseJson);
        Assert.DoesNotContain("SECRET_CONNECTION_STRING_LEAK", responseJson!, StringComparison.Ordinal);

        var error = DeserializeError(responseJson);
        Assert.Equal(BridgeErrorCodes.InternalError, error.Code);
    }

    [Fact]
    public async Task DispatchAsync_CancelledRequest_ReturnsCancelledError()
    {
        var dispatcher = CreateDefaultDispatcher();
        const string requestJson = """{"protocolVersion":"1.0","id":"77","kind":"request","type":"host.ping"}""";
        using var cts = new CancellationTokenSource();
        cts.Cancel();

        var responseJson = await dispatcher.DispatchAsync("https://app.local/index.html", requestJson, cts.Token);

        var error = DeserializeError(responseJson);
        Assert.Equal(BridgeErrorCodes.Cancelled, error.Code);
    }

    [Fact]
    public async Task DispatchAsync_SchemaProviderException_MapsErrorCodeAndMessage()
    {
        var dispatcher = new BridgeDispatcher(
            new BridgeOriginPolicy(),
            [new ThrowingHandler("sqlite.openPath", new SchemaProviderException(BridgeErrorCodes.InvalidDatabaseFile, "Archivo SQLite inválido."))]);

        const string requestJson = """{"protocolVersion":"1.0","id":"88","kind":"request","type":"sqlite.openPath"}""";
        var responseJson = await dispatcher.DispatchAsync("https://app.local/index.html", requestJson, CancellationToken.None);

        var error = DeserializeError(responseJson);
        Assert.Equal(BridgeErrorCodes.InvalidDatabaseFile, error.Code);
        Assert.Equal("Archivo SQLite inválido.", error.Message);
    }

    [Fact]
    public async Task DispatchAsync_WithRequestContext_ForwardsDroppedFilePathsToHandler()
    {
        var spyHandler = new SpyHandler("sqlite.openDropped");
        var dispatcher = new BridgeDispatcher(new BridgeOriginPolicy(), [spyHandler]);
        const string requestJson = """{"protocolVersion":"1.0","id":"90","kind":"request","type":"sqlite.openDropped"}""";
        var context = new BridgeRequestContext([@"C:\data\sample.sqlite"]);

        var responseJson = await dispatcher.DispatchAsync("https://app.local/index.html", requestJson, context, CancellationToken.None);

        Assert.NotNull(responseJson);
        Assert.True(spyHandler.WasInvoked);
        Assert.Equal([@"C:\data\sample.sqlite"], spyHandler.LastContext?.DroppedFilePaths);
    }

    private static BridgeError DeserializeError(string? responseJson)
    {
        Assert.NotNull(responseJson);
        var envelope = JsonSerializer.Deserialize<BridgeEnvelope>(responseJson!, BridgeJsonOptions.Default);
        Assert.NotNull(envelope);
        Assert.Equal(BridgeMessageTypes.HostError, envelope!.Type);
        Assert.NotNull(envelope.Error);
        return envelope.Error!;
    }

    private sealed class SpyHandler(string commandType) : IBridgeCommandHandler
    {
        public string CommandType => commandType;
        public bool WasInvoked { get; private set; }
        public BridgeRequestContext? LastContext { get; private set; }

        public Task<BridgeCommandResult> HandleAsync(
            BridgeEnvelope request,
            BridgeRequestContext context,
            CancellationToken cancellationToken)
        {
            WasInvoked = true;
            LastContext = context;
            return Task.FromResult(BridgeCommandResult.Success(BridgeMessageTypes.HostPong));
        }
    }

    private sealed class ThrowingHandler(string commandType, Exception exception) : IBridgeCommandHandler
    {
        public string CommandType => commandType;

        public Task<BridgeCommandResult> HandleAsync(
            BridgeEnvelope request,
            BridgeRequestContext context,
            CancellationToken cancellationToken) =>
            Task.FromException<BridgeCommandResult>(exception);
    }
}
