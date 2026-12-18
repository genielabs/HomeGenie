// SPDX-License-Identifier: AGPL-3.0-or-later
using System;
using System.IO;
using System.Text;
using HomeGenie.Service;

namespace HomeGenie.Automation.Scripting;

/// <summary>
/// Access the resource folders of installed widgets.
/// Class instance accessor: **Widgets** (C#), **$$.widgets** (JavaScript), **hg.Widgets** (Python).
/// </summary>
/// <example>
/// <code>
/// var widget = Widgets.WithName("multimedia/radio-vulkan");
/// widget.WriteFile("2026-12-17/audio/01.wav", audioBytes);
/// widget.WriteFile("2026-12-17/edition.json", edition.ToString());
/// widget.WriteFile("index.json", index.ToString());
/// </code>
/// </example>
[Serializable]
public sealed class WidgetsHelper
{
    private readonly string root;

    internal WidgetsHelper(string root) => this.root = root;

    /// <summary>Select a widget by its component identifier, without a file extension.</summary>
    /// <param name="componentId">Library-relative identifier, for example multimedia/radio-vulkan.</param>
    /// <returns>An independent handle. File operations check that the widget is installed.</returns>
    public WidgetResources WithName(string componentId) => new WidgetResources(root, componentId);
}

/// <summary>
/// Files beneath one widget's resource folder. Use relative paths with forward slashes,
/// as in the widget controller's this.resource(path). Source files beside the folder are outside its scope.
/// </summary>
/// <remarks>
/// Each write publishes one complete file. For a collection, write new content under
/// distinct paths before replacing its index. Separate calls do not form a transaction.
/// Invalid paths, missing widgets and archive limit violations raise exceptions.
/// </remarks>
[Serializable]
public sealed class WidgetResources
{
    private readonly string root;
    private readonly string target;

    internal WidgetResources(string root, string target)
    {
        this.root = root;
        this.target = target;
    }

    /// <summary>List the widget's resource files recursively, excluding private files and package metadata.</summary>
    /// <returns>Sorted paths relative to the resource folder, or an empty array.</returns>
    public string[] ListFiles() => WidgetArchive.ListAssets(root, target);

    /// <summary>Check whether a resource file exists.</summary>
    /// <param name="path">Relative file path.</param>
    /// <returns>True for an existing file, false for a directory or missing file.</returns>
    public bool FileExists(string path) => WidgetArchive.ReadAsset(root, target, path, File.Exists);

    /// <summary>Read a binary resource.</summary>
    /// <param name="path">Relative file path.</param>
    /// <returns>The complete file as bytes.</returns>
    public byte[] ReadFile(string path) => WidgetArchive.ReadAsset(root, target, path, File.ReadAllBytes);

    /// <summary>Read a UTF-8 text resource.</summary>
    /// <param name="path">Relative file path.</param>
    /// <returns>The contents as a string.</returns>
    public string ReadText(string path) => WidgetArchive.ReadAsset(root, target, path, File.ReadAllText);

    /// <summary>Create or replace a binary resource, creating parent directories as needed.</summary>
    /// <param name="path">Relative file path.</param>
    /// <param name="content">File bytes, for example WAV audio or a PNG image.</param>
    public void WriteFile(string path, byte[] content) => WidgetArchive.WriteAsset(root, target, path, content);

    /// <summary>Create or replace a text resource using UTF-8 without a byte order mark.</summary>
    /// <param name="path">Relative file path.</param>
    /// <param name="text">Text to store, for example serialized JSON or SVG markup.</param>
    public void WriteFile(string path, string text) => WriteFile(path, Encoding.UTF8.GetBytes(text));

    /// <summary>Delete one existing resource file. Directories are never deleted recursively.</summary>
    /// <param name="path">Relative file path.</param>
    /// <exception cref="FileNotFoundException">The resource does not exist.</exception>
    public void DeleteFile(string path) => WidgetArchive.DeleteAsset(root, target, path);
}
