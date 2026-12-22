package eu.kanade.presentation.theme

import android.content.Context
import android.content.SharedPreferences
import android.content.res.Configuration
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.Typography
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import eu.kanade.presentation.theme.colorscheme.MonetCompatColorScheme
import org.json.JSONObject

/**
 * readestPM's look, for readestPMG to match: the colours of the bird set and
 * whether it is dark (night hours included), and the interface font. readestPM's
 * page saves them after each start and when the look changes (src/pm/nativeWelcome.ts,
 * the same record the Android welcome screen draws from).
 */
object ReadestLook {
    class Look(
        val dark: Boolean,
        val page: Color,
        val surface: Color,
        val line: Color,
        val ink: Color,
        val soft: Color,
        val faint: Color,
        val accent: Color,
        val font: String,
        val version: String,
        val build: Int,
    )

    private const val PREFS = "pm_welcome"
    private const val KEY = "look"
    private val state = mutableStateOf<Look?>(null)
    private var watching: SharedPreferences? = null

    // Kept here: SharedPreferences holds its listeners weakly.
    private val listener = SharedPreferences.OnSharedPreferenceChangeListener { prefs, key ->
        if (key == KEY) state.value = read(prefs)
    }

    /** The look now; read in a composable, it follows each new save. */
    fun current(context: Context): Look? {
        if (watching == null) {
            val prefs = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            state.value = read(prefs)
            prefs.registerOnSharedPreferenceChangeListener(listener)
            watching = prefs
        }
        return state.value
    }

    private fun read(prefs: SharedPreferences): Look? = try {
        prefs.getString(KEY, null)?.let { json ->
            val o = JSONObject(json)
            fun c(key: String) = Color(o.getInt(key))
            Look(
                dark = o.optBoolean("dark", false),
                page = c("page"), surface = c("surface"), line = c("line"), ink = c("ink"),
                soft = c("soft"), faint = c("faint"), accent = c("accent"),
                font = o.optString("font"),
                version = o.optString("version"),
                build = o.optInt("build"),
            )
        }
    } catch (e: Exception) {
        null
    }

    /** Material colours built from readestPM's: its page, ink and accent exactly, the rest from the accent. */
    fun colorScheme(look: Look, amoled: Boolean): ColorScheme {
        val base = MonetCompatColorScheme.generateColorSchemeFromSeed(seed = look.accent, dark = look.dark)
        val page = if (look.dark && amoled) Color.Black else look.page
        val raised = look.surface.copy(alpha = 1f)
        return base.copy(
            primary = look.accent,
            onPrimary = if (look.accent.luminance() > 0.5f) Color.Black else Color.White,
            background = page,
            onBackground = look.ink,
            surface = page,
            onSurface = look.ink,
            surfaceVariant = raised,
            onSurfaceVariant = look.soft,
            outline = look.faint,
            outlineVariant = look.line,
            surfaceContainerLowest = page,
            surfaceContainerLow = lerp(page, raised, 0.5f),
            surfaceContainer = raised,
            surfaceContainerHigh = lerp(raised, look.ink, 0.04f),
            surfaceContainerHighest = lerp(raised, look.ink, 0.08f),
        )
    }

    /** The app's configuration with readestPM's dark or light, for isSystemInDarkTheme(). */
    fun configuration(base: Configuration, dark: Boolean): Configuration = Configuration(base).apply {
        uiMode = (uiMode and Configuration.UI_MODE_NIGHT_MASK.inv()) or
            (if (dark) Configuration.UI_MODE_NIGHT_YES else Configuration.UI_MODE_NIGHT_NO)
    }

    // readestPM's interface fonts, carried in the app (res/font/pm_*.ttf, also
    // used by its Android welcome screen). Another font, or the system's: none.
    private val FONTS = mapOf(
        "bitter" to "pm_bitter", "inter" to "pm_inter", "intervariable" to "pm_inter",
        "literata" to "pm_literata", "merriweather" to "pm_merriweather", "notosans" to "pm_notosans",
        "opensans" to "pm_opensans", "roboto" to "pm_roboto", "robotoslab" to "pm_robotoslab",
        "vollkorn" to "pm_vollkorn",
    )

    @OptIn(ExperimentalTextApi::class)
    private fun family(context: Context, font: String): FontFamily? {
        val name = FONTS[font.lowercase().filter { it.isLetterOrDigit() }] ?: return null
        val id = context.resources.getIdentifier(name, "font", context.packageName)
        if (id == 0) return null
        return FontFamily(
            listOf(400, 500, 600, 700, 800).map { weight ->
                Font(
                    id,
                    FontWeight(weight),
                    variationSettings = FontVariation.Settings(FontVariation.weight(weight)),
                )
            },
        )
    }

    /** Material's type scale in readestPM's interface font, or null to keep Mihon's. */
    fun typography(context: Context, font: String?): Typography? {
        val family = font?.let { family(context, it) } ?: return null
        fun TextStyle.f() = copy(fontFamily = family)
        return Typography().run {
            copy(
                displayLarge = displayLarge.f(), displayMedium = displayMedium.f(), displaySmall = displaySmall.f(),
                headlineLarge = headlineLarge.f(), headlineMedium = headlineMedium.f(),
                headlineSmall = headlineSmall.f(), titleLarge = titleLarge.f(), titleMedium = titleMedium.f(),
                titleSmall = titleSmall.f(), bodyLarge = bodyLarge.f(), bodyMedium = bodyMedium.f(),
                bodySmall = bodySmall.f(), labelLarge = labelLarge.f(), labelMedium = labelMedium.f(),
                labelSmall = labelSmall.f(),
            )
        }
    }
}

@Composable
fun readestLook(): ReadestLook.Look? = ReadestLook.current(LocalContext.current)
