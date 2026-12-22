import Foundation

// readestPM: what the Android app keeps in the phone's Music folder (MP3
// exports in Music/readestPM/<book>, audiobook chapters in
// Music/readestPM/Sách nói/<book>), the iPhone keeps in the app's Documents
// folder, which the Files app shows under readestPM. These stand in for the
// Android media store behind list_music_files, delete_music_files and
// save_audio_to_music, so the same pages work on both.
enum PmFiles {
  static let audio: Set<String> = ["mp3", "m4a", "m4b", "aac", "ogg", "opus", "wav", "flac"]

  struct Found {
    let url: URL
    let id: Int64
    let name: String
    let book: String
    let size: UInt64
  }

  static func documents() throws -> URL {
    try FileManager.default.url(
      for: .documentDirectory, in: .userDomainMask, appropriateFor: nil, create: true
    ).resolvingSymlinksInPath()
  }

  /// `folder` under Documents, kept inside it whatever it says. The Files
  /// app shows Documents as the app's own readestPM folder, so a leading
  /// "readestPM" is left out, as export_queue.rs does for the MP3 exports.
  static func folder(_ folder: String, in documents: URL) -> URL {
    var dir = documents
    let parts = folder.split(whereSeparator: { $0 == "/" || $0 == "\\" })
      .filter { $0 != "." && $0 != ".." }
    for (i, part) in parts.enumerated() where !(i == 0 && part == "readestPM") {
      dir.appendPathComponent(String(part), isDirectory: true)
    }
    return dir
  }

  /// A file's id: FNV-1a of its path under Documents, kept to 53 bits so
  /// JavaScript reads it exactly. The same file has the same id in every list.
  static func id(of relative: String) -> Int64 {
    var hash: UInt64 = 0xcbf2_9ce4_8422_2325
    for byte in relative.utf8 {
      hash ^= UInt64(byte)
      hash = hash &* 0x0000_0100_0000_01b3
    }
    return Int64(hash & 0x1f_ffff_ffff_ffff)
  }

  private static func relative(_ url: URL, to root: URL) -> String? {
    let base = root.standardizedFileURL.path
    let path = url.resolvingSymlinksInPath().standardizedFileURL.path
    guard path.hasPrefix(base + "/") else { return nil }
    return String(path.dropFirst(base.count + 1))
  }

  /// The audio files under `folder`, each with the folder it sits in below
  /// `folder` ("" for one directly in it).
  static func list(_ folder: String) throws -> [Found] {
    let docs = try documents()
    let root = self.folder(folder, in: docs)
    let keys: [URLResourceKey] = [.isRegularFileKey, .fileSizeKey]
    guard
      let walk = FileManager.default.enumerator(
        at: root, includingPropertiesForKeys: keys, options: [.skipsHiddenFiles])
    else { return [] }
    var found: [Found] = []
    for case let url as URL in walk {
      guard audio.contains(url.pathExtension.lowercased()),
        let values = try? url.resourceValues(forKeys: Set(keys)),
        values.isRegularFile == true,
        let underDocs = relative(url, to: docs),
        let underRoot = relative(url, to: root)
      else { continue }
      let parts = underRoot.split(separator: "/").map(String.init)
      found.append(
        Found(
          url: url,
          id: id(of: underDocs),
          name: parts.last ?? url.lastPathComponent,
          book: parts.dropLast().joined(separator: "/"),
          size: UInt64(values.fileSize ?? 0)
        ))
    }
    return found
  }

  /// Deletes the audio files with these ids, and a book's folder once empty.
  static func delete(_ ids: [Int64]) -> (deleted: Int, failed: Int) {
    guard let docs = try? documents(), let files = try? list("") else {
      return (0, ids.count)
    }
    let byId = Dictionary(files.map { ($0.id, $0.url) }, uniquingKeysWith: { first, _ in first })
    var deleted = 0
    var failed = 0
    let manager = FileManager.default
    for id in ids {
      guard let url = byId[id] else {
        failed += 1
        continue
      }
      do {
        try manager.removeItem(at: url)
        deleted += 1
        let parent = url.deletingLastPathComponent().resolvingSymlinksInPath()
        if parent.standardizedFileURL.path != docs.standardizedFileURL.path,
          (try? manager.contentsOfDirectory(atPath: parent.path))?.isEmpty == true
        {
          try? manager.removeItem(at: parent)
        }
      } catch {
        NSLog("readestPM: could not delete %@: %@", url.path, error.localizedDescription)
        failed += 1
      }
    }
    return (deleted, failed)
  }

  /// Copies a finished file into Documents/<folder>/<name>, over one of the same name.
  static func save(from source: String, name: String, folder: String) throws {
    let dir = self.folder(folder, in: try documents())
    let manager = FileManager.default
    try manager.createDirectory(at: dir, withIntermediateDirectories: true)
    let safeName = name.replacingOccurrences(of: "/", with: " ")
    let target = dir.appendingPathComponent(safeName, isDirectory: false)
    if manager.fileExists(atPath: target.path) {
      try manager.removeItem(at: target)
    }
    try manager.copyItem(at: URL(fileURLWithPath: source), to: target)
  }
}
