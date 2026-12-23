// readestPM: keeps an MP3 export going while the iPhone is locked.
//
// iOS pauses an app a few seconds after the phone locks unless it plays sound
// or runs a task iOS allows. The export (src-tauri/src/export_queue.rs) tells
// this class when it starts, how far it is, and when it ends:
//   - Rain or sea waves on a loop, as the Android build does (Hush.kt). The
//     app's "audio" background mode keeps it running while the sound plays.
//   - With the sound off, on iOS 26 and later: a continued processing task.
//     iOS shows its progress in a Live Activity, and the reader can cancel it
//     there, which pauses the export. It is not the first choice: on the
//     owner's iOS 27 phone the export stopped with it. iOS freezes such tasks
//     on a locked phone (developer.apple.com/forums/thread/796138) and ends
//     one whose progress stands still for about 30 seconds (thread 805554).
//     Its identifier needs BGTaskSchedulerPermittedIdentifiers with
//     "<bundle id>.export.*" in Info.plist (scripts/ios-unsigned-prep.sh).
// Either way iOS closes an app that uses too much of the processor in the
// background (80% of one core over a minute), so the export rests between
// sentences there: `breath()` tells it when, export_queue.rs how long.

import AVFoundation
import BackgroundTasks
import Foundation
import UIKit
import os

private let keeperLog = Logger(subsystem: Bundle.main.bundleIdentifier ?? "readestPM", category: "ExportKeeper")

final class ExportKeeper {
  static let shared = ExportKeeper()

  static let rain = "rain"
  static let waves = "waves"
  static let off = "off"
  private static let soundKey = "readestpm_export_sound"

  private var active = false
  private var player: AVAudioPlayer?
  private var playing: String?
  // BGContinuedProcessingTask, kept untyped so older iOS can load the class.
  private var task: AnyObject?
  private var cancelled = false
  private var title = ""
  private var text = ""
  private var units: Int64 = 0
  // Read Aloud holds the audio session, on its own terms.
  private var speechOwnsSession = false

  // Units of a whole export: fine enough that every sentence moves it.
  private static let wholeExport: Int64 = 1_000_000

  private init() {
    let center = NotificationCenter.default
    center.addObserver(
      forName: Notification.Name("ReadestTTSAudioSessionClaimed"), object: nil, queue: .main
    ) { [weak self] _ in self?.speechOwnsSession = true }
    // Read Aloud let go of the session, which silenced the sound with it.
    center.addObserver(
      forName: Notification.Name("ReadestTTSAudioSessionReleased"), object: nil, queue: .main
    ) { [weak self] _ in
      self?.speechOwnsSession = false
      self?.restartSound()
    }
    // After a phone call or another app's sound.
    center.addObserver(
      forName: AVAudioSession.interruptionNotification, object: nil, queue: .main
    ) { [weak self] note in
      let raw = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt
      if raw == AVAudioSession.InterruptionType.ended.rawValue { self?.keepSoundGoing() }
    }
    center.addObserver(
      forName: AVAudioSession.mediaServicesWereResetNotification, object: nil, queue: .main
    ) { [weak self] _ in self?.restartSound() }
    center.addObserver(
      forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main
    ) { [weak self] _ in self?.keepSoundGoing() }
  }

  private var sound: String {
    UserDefaults.standard.string(forKey: Self.soundKey) ?? Self.rain
  }

  /// The reader's choice in the export queue; changes a sound already playing.
  func choose(sound: String) {
    let before = self.sound
    UserDefaults.standard.set(sound, forKey: Self.soundKey)
    guard active, sound != before else { return }
    stopSound()
    if sound == Self.off {
      _ = requestTask()
    } else {
      endTask(success: true)
      startSound()
    }
  }

  /// One call per change of the export. Returns true once after the reader
  /// cancelled it from the Live Activity, for the export to pause.
  func update(running: Bool, title: String, text: String, fraction: Double) -> Bool {
    if !running {
      finish(success: true)
      return takeCancel()
    }
    // Cancelled since the last call: say so, and start nothing again.
    if takeCancel() { return true }
    self.title = title
    self.text = text
    if !active {
      active = true
      cancelled = false
      units = 0
      if sound == Self.off {
        _ = requestTask()
      } else {
        startSound()
      }
    } else {
      keepSoundGoing()
    }
    showProgress(Int64(max(0, min(1, fraction)) * Double(Self.wholeExport)))
    return takeCancel()
  }

  /// Between two sentences of the export: whether the app is in the background,
  /// the processor time it has used since it started, and whether the reader
  /// cancelled the export.
  func breath() -> (background: Bool, cpuSeconds: Double, cancelled: Bool) {
    if active {
      keepSoundGoing()
      showProgress(units)
    }
    var used = rusage()
    getrusage(RUSAGE_SELF, &used)
    let seconds = { (time: timeval) in Double(time.tv_sec) + Double(time.tv_usec) / 1_000_000 }
    return (
      UIApplication.shared.applicationState == .background,
      seconds(used.ru_utime) + seconds(used.ru_stime),
      takeCancel()
    )
  }

  private func takeCancel() -> Bool {
    let was = cancelled
    cancelled = false
    return was
  }

  private func finish(success: Bool) {
    active = false
    endTask(success: success)
    stopSound()
  }

  private func endTask(success: Bool) {
    if #available(iOS 26.0, *), let task = task as? BGContinuedProcessingTask {
      task.progress.completedUnitCount = task.progress.totalUnitCount
      task.setTaskCompleted(success: success)
    }
    task = nil
  }

  // MARK: The continued processing task (iOS 26+)

  private func requestTask() -> Bool {
    guard #available(iOS 26.0, *) else { return false }
    let bundle = Bundle.main.bundleIdentifier ?? "com.primogin.readest"
    let identifier = "\(bundle).export.\(UUID().uuidString)"
    let registered = BGTaskScheduler.shared.register(forTaskWithIdentifier: identifier, using: .main) {
      [weak self] task in
      guard let task = task as? BGContinuedProcessingTask else {
        task.setTaskCompleted(success: false)
        return
      }
      self?.attach(task)
    }
    guard registered else {
      keeperLog.error("Export task not registered: the export stops when the phone locks")
      return false
    }
    let request = BGContinuedProcessingTaskRequest(
      identifier: identifier,
      title: title.isEmpty ? "readestPM" : title,
      subtitle: text
    )
    // Now or not at all: later it would be of no use.
    request.strategy = .fail
    do {
      try BGTaskScheduler.shared.submit(request)
      return true
    } catch {
      keeperLog.error("Export task refused: \(error.localizedDescription, privacy: .public)")
      return false
    }
  }

  @available(iOS 26.0, *)
  private func attach(_ task: BGContinuedProcessingTask) {
    guard active, sound == Self.off else {
      task.setTaskCompleted(success: true)
      return
    }
    self.task = task
    task.progress.totalUnitCount = Self.wholeExport
    task.expirationHandler = { [weak self] in
      DispatchQueue.main.async {
        guard let self = self else { return }
        // The reader cancelled it, or iOS ended it: pause the export; it
        // goes on when the reader presses Go On.
        keeperLog.log("Export task ended by the system or the reader")
        self.cancelled = true
        self.task = nil
        self.active = false
        task.setTaskCompleted(success: false)
      }
    }
    showProgress(units)
  }

  /// Always at least one unit on: iOS ends a task that stands still.
  private func showProgress(_ reached: Int64) {
    units = min(max(units + 1, reached), Self.wholeExport - 1)
    guard #available(iOS 26.0, *), let task = task as? BGContinuedProcessingTask else { return }
    task.progress.completedUnitCount = units
    task.updateTitle(title.isEmpty ? task.title : title, subtitle: text)
  }

  // MARK: The export sound

  private func startSound() {
    let sound = self.sound
    guard sound != Self.off, player == nil else { return }
    do {
      try holdSession()
      let made = try AVAudioPlayer(data: Self.wav(Self.samples(sound)))
      made.numberOfLoops = -1
      made.prepareToPlay()
      made.play()
      player = made
      playing = sound
    } catch {
      // Without it the export still goes on while the screen is on.
      keeperLog.error("Export sound not played: \(error.localizedDescription, privacy: .public)")
    }
  }

  private func holdSession() throws {
    let session = AVAudioSession.sharedInstance()
    if !speechOwnsSession {
      try session.setCategory(.playback, mode: .default, options: [.mixWithOthers])
    }
    try session.setActive(true)
  }

  /// Plays on when something else stopped the sound; without it iOS would
  /// pause the export. During a phone call this fails, and is tried again.
  private func keepSoundGoing() {
    guard active, sound != Self.off else { return }
    guard let player = player else { return startSound() }
    guard !player.isPlaying else { return }
    do {
      try holdSession()
      player.play()
    } catch {
      keeperLog.error("Export sound not resumed: \(error.localizedDescription, privacy: .public)")
    }
  }

  private func restartSound() {
    guard active, sound != Self.off else { return }
    stopSound()
    startSound()
  }

  private func stopSound() {
    player?.stop()
    player = nil
    playing = nil
  }

  private static let rate = 22050
  // The sound repeats after this many seconds; two waves of ten seconds.
  private static let seconds = 20
  private static let fade = rate / 2

  /// One loop of the sound, its end faded into its start so it never clicks.
  static func samples(_ sound: String) -> [Int16] {
    let length = rate * seconds
    var raw = sound == waves ? makeWaves(length + fade) : makeRain(length + fade)
    for i in 0..<fade {
      let t = Float(i) / Float(fade)
      raw[i] = raw[i] * t + raw[length + i] * (1 - t)
    }
    var peak: Float = 1e-6
    for i in 0..<length { peak = max(peak, abs(raw[i])) }
    let gain = 0.5 / peak * Float(Int16.max)
    return (0..<length).map { Int16(max(-32767, min(32767, raw[$0] * gain))) }
  }

  /// A small random generator that gives the same sound each time.
  private struct Noise {
    var state: UInt64
    mutating func next() -> Float {
      state = state &* 6_364_136_223_846_793_005 &+ 1_442_695_040_888_963_407
      return Float(state >> 40) / Float(1 << 24)
    }
  }

  // Soft, steady hiss with drops falling here and there.
  private static func makeRain(_ length: Int) -> [Float] {
    var noise = Noise(state: 7)
    var out = [Float](repeating: 0, count: length)
    var low: Float = 0, slow: Float = 0, drop: Float = 0, dropLow: Float = 0
    for i in 0..<length {
      let white = noise.next() * 2 - 1
      low += 0.35 * (white - low)
      slow += 0.002 * (low - slow)
      // Roughly forty drops a second, each a short tap of noise.
      if noise.next() < 40 / Float(rate) { drop = 0.4 + noise.next() * 0.6 }
      drop *= 0.996
      dropLow += 0.5 * (white * drop - dropLow)
      out[i] = (low - slow) * 0.6 + dropLow * 0.5
    }
    return out
  }

  // Deep rumble that swells and falls back every ten seconds, with foam on top.
  private static func makeWaves(_ length: Int) -> [Float] {
    var noise = Noise(state: 11)
    var out = [Float](repeating: 0, count: length)
    var brown: Float = 0, hiss: Float = 0
    let period = Float(rate * seconds) / 2
    for i in 0..<length {
      let white = noise.next() * 2 - 1
      brown = (brown + 0.02 * white) * 0.998
      hiss += 0.3 * (white - hiss)
      let phase = Float(i).truncatingRemainder(dividingBy: period) / period
      let swell = Float(pow(0.5 - 0.5 * cos(2 * Double.pi * Double(phase)), 1.5))
      out[i] = brown * (0.25 + 0.75 * swell) * 8 + (white - hiss) * swell * 0.15
    }
    return out
  }

  /// 16-bit mono PCM in a WAV container, for AVAudioPlayer.
  static func wav(_ samples: [Int16]) -> Data {
    var data = Data()
    func put<T: FixedWidthInteger>(_ value: T) {
      withUnsafeBytes(of: value.littleEndian) { data.append(contentsOf: $0) }
    }
    let bytes = samples.count * 2
    data.append(contentsOf: Array("RIFF".utf8))
    put(UInt32(36 + bytes))
    data.append(contentsOf: Array("WAVEfmt ".utf8))
    put(UInt32(16))
    put(UInt16(1))
    put(UInt16(1))
    put(UInt32(rate))
    put(UInt32(rate * 2))
    put(UInt16(2))
    put(UInt16(16))
    data.append(contentsOf: Array("data".utf8))
    put(UInt32(bytes))
    samples.withUnsafeBufferPointer { buffer in
      for sample in buffer { put(sample) }
    }
    return data
  }
}
