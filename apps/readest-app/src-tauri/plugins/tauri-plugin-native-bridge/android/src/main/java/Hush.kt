package com.readest.native_bridge

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.pow
import kotlin.random.Random

/**
 * Plays rain or sea waves while MP3 files are exported. Some phones, like
 * HarmonyOS running Android apps, freeze an app once the screen is off unless
 * it is playing sound, as read-aloud does; this lets the export go on. The
 * sound is made here, so there is no file to ship.
 */
object Hush {
    const val RAIN = "rain"
    const val WAVES = "waves"
    const val OFF = "off"

    private const val PREFS = "readestpm_export"
    private const val KEY = "sound"
    private const val RATE = 22050
    // The sound repeats after this many seconds; two waves of ten seconds.
    private const val SECONDS = 20
    private const val FADE = RATE / 2

    private var track: AudioTrack? = null
    private var playing: String? = null

    /** What the reader chose; kept for an export started before the page opens. */
    @Synchronized
    fun choose(context: Context, sound: String) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit().putString(KEY, sound).apply()
        if (playing != null && playing != sound) {
            stop()
            start(context)
        }
    }

    @Synchronized
    fun start(context: Context) {
        if (track != null) return
        val sound = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getString(KEY, RAIN) ?: RAIN
        if (sound == OFF) return
        val samples = make(sound)
        try {
            val made = AudioTrack.Builder()
                .setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                        .build()
                )
                .setAudioFormat(
                    AudioFormat.Builder()
                        .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .setSampleRate(RATE)
                        .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                        .build()
                )
                .setTransferMode(AudioTrack.MODE_STATIC)
                .setBufferSizeInBytes(samples.size * 2)
                .build()
            made.write(samples, 0, samples.size)
            made.setLoopPoints(0, samples.size, -1)
            made.play()
            track = made
            playing = sound
        } catch (e: Exception) {
            // Without it the export still runs while the screen is on.
        }
    }

    @Synchronized
    fun stop() {
        track?.let {
            try {
                it.stop()
            } catch (e: Exception) {
            }
            it.release()
        }
        track = null
        playing = null
    }

    /** One loop of the sound, its end faded into its start so it never clicks. */
    internal fun make(sound: String): ShortArray {
        val length = RATE * SECONDS
        val raw = if (sound == WAVES) waves(length + FADE) else rain(length + FADE)
        for (i in 0 until FADE) {
            val t = i.toFloat() / FADE
            raw[i] = raw[i] * t + raw[length + i] * (1 - t)
        }
        var peak = 1e-6f
        for (i in 0 until length) peak = max(peak, kotlin.math.abs(raw[i]))
        val gain = 0.5f / peak * Short.MAX_VALUE
        return ShortArray(length) { (raw[it] * gain).toInt().toShort() }
    }

    // Soft, steady hiss with drops falling here and there.
    private fun rain(length: Int): FloatArray {
        val random = Random(7)
        val out = FloatArray(length)
        var low = 0f
        var slow = 0f
        var drop = 0f
        var dropLow = 0f
        for (i in 0 until length) {
            val white = random.nextFloat() * 2 - 1
            low += 0.35f * (white - low)
            slow += 0.002f * (low - slow)
            // Roughly forty drops a second, each a short tap of noise.
            if (random.nextFloat() < 40f / RATE) drop = 0.4f + random.nextFloat() * 0.6f
            drop *= 0.996f
            dropLow += 0.5f * (white * drop - dropLow)
            out[i] = (low - slow) * 0.6f + dropLow * 0.5f
        }
        return out
    }

    // Deep rumble that swells and falls back every ten seconds, with foam on top.
    private fun waves(length: Int): FloatArray {
        val random = Random(11)
        val out = FloatArray(length)
        var brown = 0f
        var hiss = 0f
        val period = RATE * SECONDS / 2f
        for (i in 0 until length) {
            val white = random.nextFloat() * 2 - 1
            brown = (brown + 0.02f * white) * 0.998f
            hiss += 0.3f * (white - hiss)
            val phase = (i % period) / period
            val swell = (0.5 - 0.5 * cos(2 * PI * phase)).pow(1.5).toFloat()
            out[i] = brown * (0.25f + 0.75f * swell) * 8f + (white - hiss) * swell * 0.15f
        }
        return out
    }
}
