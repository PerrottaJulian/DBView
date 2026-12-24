using DbView.Core.Bridge;

namespace DbView.Host.Security;

/// <summary>
/// Validates local SQLite file paths coming from native dialogs, recent entries or drag-and-drop.
/// </summary>
public static class SqlitePathValidator
{
    private static readonly HashSet<string> AllowedDroppedExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".sqlite",
        ".db",
        ".sqlite3",
        ".db3",
    };

    public static bool TryValidateExistingFilePath(
        string? rawPath,
        out string fullPath,
        out string errorCode,
        out string errorMessage)
    {
        fullPath = string.Empty;
        errorCode = string.Empty;
        errorMessage = string.Empty;

        if (string.IsNullOrWhiteSpace(rawPath))
        {
            errorCode = BridgeErrorCodes.InvalidPayload;
            errorMessage = "No se indicó ninguna ruta de archivo SQLite.";
            return false;
        }

        var trimmed = rawPath.Trim();
        if (!Path.IsPathFullyQualified(trimmed))
        {
            errorCode = BridgeErrorCodes.InvalidPayload;
            errorMessage = "La ruta del archivo SQLite debe ser una ruta local completa.";
            return false;
        }

        try
        {
            fullPath = Path.GetFullPath(trimmed);
        }
        catch (Exception ex) when (ex is ArgumentException or NotSupportedException or PathTooLongException)
        {
            errorCode = BridgeErrorCodes.InvalidPayload;
            errorMessage = "La ruta del archivo SQLite contiene caracteres inválidos.";
            return false;
        }

        if (Directory.Exists(fullPath))
        {
            errorCode = BridgeErrorCodes.UnsupportedFileType;
            errorMessage = "La ruta seleccionada corresponde a una carpeta, no a un archivo SQLite.";
            return false;
        }

        if (!File.Exists(fullPath))
        {
            errorCode = BridgeErrorCodes.FileNotFound;
            errorMessage = "No se encontró el archivo SQLite en la ruta indicada. Verificá que siga existiendo.";
            return false;
        }

        return true;
    }

    public static bool IsAllowedDroppedExtension(string? path)
    {
        if (string.IsNullOrWhiteSpace(path))
        {
            return false;
        }

        var extension = Path.GetExtension(path);
        return AllowedDroppedExtensions.Contains(extension);
    }
}
