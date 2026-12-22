package com.bilingify.readest

import android.animation.Animator
import android.animation.AnimatorListenerAdapter
import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Outline
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.ViewOutlineProvider
import android.view.animation.AccelerateDecelerateInterpolator
import android.view.animation.PathInterpolator
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import org.json.JSONObject
import kotlin.math.max
import kotlin.math.min

/**
 * The welcome screen, drawn by Android (NativeWelcome). A copy of the page's
 * AppChooser (src/pm/AppChooser.tsx, appChooser.css): the bird badge, the
 * headline whose words slide up one by one, the two cards and the note.
 */
@SuppressLint("ViewConstructor")
class WelcomeView(
    context: Context,
    val look: Look,
    private val onChoose: (Choice) -> Unit,
    private val onSettled: () -> Unit,
) : FrameLayout(context) {

    enum class Choice { BOOKS, MANGA }

    class Text(
        val label: String, val welcome: String, val corner: String, val question: String,
        val booksSub: String, val booksGo: String, val mangaSub: String, val mangaGo: String,
        val note: String, val mangaFailed: String,
    )

    /** What the page saved: its colours (ARGB), font, bird and words. */
    class Look(
        val page: Int, val surface: Int, val line: Int, val ink: Int, val soft: Int,
        val faint: Int, val accent: Int, val font: String, val bird: String, val text: Text,
    ) {
        companion object {
            fun parse(o: JSONObject): Look {
                val t = o.getJSONObject("text")
                fun s(key: String) = t.getString(key).also { require(it.isNotBlank()) }
                return Look(
                    page = o.getInt("page"), surface = o.getInt("surface"), line = o.getInt("line"),
                    ink = o.getInt("ink"), soft = o.getInt("soft"), faint = o.getInt("faint"),
                    accent = o.getInt("accent"), font = o.optString("font"),
                    bird = o.getString("bird"),
                    text = Text(
                        s("label"), s("welcome"), s("corner"), s("question"), s("booksSub"),
                        s("booksGo"), s("mangaSub"), s("mangaGo"), s("note"), s("mangaFailed"),
                    ),
                )
            }
        }
    }

    private val ease = PathInterpolator(0.2f, 0.8f, 0.2f, 1f)
    private val bounce = PathInterpolator(0.3f, 1.8f, 0.5f, 1f)
    private val typeface = fontFor(context, look.font)
    private val column = LinearLayout(context)
    private val scroll = ScrollView(context)
    private val words = mutableListOf<View>()
    // Badge, subline, the two cards, the note: fade and slide 14dp, with delays.
    private val parts = mutableListOf<Pair<View, Long>>()
    private val cards = mutableListOf<Card>()
    private val bgPaint = Paint()
    private var entered = false
    private var leaving = false
    private var sidePad = 0
    private var insetTop = 0
    private var insetBottom = 0

    init {
        setWillNotDraw(false)
        isClickable = true // nothing behind it is touched while it shows
        isFocusable = true
        importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
        contentDescription = look.text.label

        column.orientation = LinearLayout.VERTICAL
        column.gravity = Gravity.CENTER_HORIZONTAL
        column.showDividers = LinearLayout.SHOW_DIVIDER_MIDDLE
        column.dividerDrawable = GradientDrawable().apply { setSize(1, dp(14)) }
        scroll.isFillViewport = true
        scroll.isVerticalScrollBarEnabled = false
        scroll.overScrollMode = OVER_SCROLL_NEVER
        scroll.addView(column, ViewGroup.LayoutParams(MATCH, ViewGroup.LayoutParams.WRAP_CONTENT))
        addView(scroll, LayoutParams(MATCH, MATCH))

        column.addView(badge(), linear(top = dp(8)))
        column.addView(headline(), linear(top = dp(4), width = MATCH))
        column.addView(subline())
        val books = Card(Choice.BOOKS, "readestPM", look.text.booksSub, look.text.booksGo)
        val manga = Card(Choice.MANGA, "readestPMG", look.text.mangaSub, look.text.mangaGo)
        column.addView(books, linear(top = dp(6), width = MATCH))
        column.addView(manga, linear(width = MATCH))
        column.addView(View(context), LinearLayout.LayoutParams(1, 0, 1f))
        column.addView(note())
        cards += books
        cards += manga
        parts += column.getChildAt(0) to 0L
        parts += column.getChildAt(2) to 380L
        parts += column.getChildAt(6) to 620L
        parts.forEach { (v, _) -> v.alpha = 0f; v.translationY = dp(14).toFloat() }

        ViewCompat.setOnApplyWindowInsetsListener(this) { _, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            insetTop = bars.top
            insetBottom = bars.bottom
            pad()
            insets
        }
    }

    // About a second in all, like ENTRANCE_LENGTH in AppChooser.tsx.
    fun enter() {
        if (entered || leaving) return
        entered = true
        if (StartupTimes.welcomeEntrance == 0L) StartupTimes.welcomeEntrance = System.currentTimeMillis()
        words.forEachIndexed { i, word ->
            word.translationY = word.height * 1.05f
            word.animate().translationY(0f).setDuration(550).setStartDelay(120L + 45L * i)
                .setInterpolator(ease).start()
        }
        parts.forEach { (v, delay) ->
            v.animate().alpha(1f).translationY(0f).setDuration(500).setStartDelay(delay)
                .setInterpolator(ease).start()
        }
        cards[0].appearIn(460L)
        cards[1].appearIn(540L)
        // The glows drift and the buttons shine from the start: on the owner's
        // phone the cards turned round exactly when this began (1.5.1 and three
        // test builds; redrawing them each frame did not do it), and showed
        // square until then.
        cards.forEach { it.settle() }
        postDelayed({
            if (leaving) return@postDelayed
            onSettled()
        }, 620L + 500L)
    }

    /** "Read books" before the books part is ready: the card shows it waits. */
    fun waitForBooks() {
        cards.firstOrNull { it.choice == Choice.BOOKS }?.animate()?.alpha(0.7f)?.setDuration(200)?.start()
    }

    fun leave(fade: Boolean, done: () -> Unit) {
        leaving = true
        cards.forEach { it.stop() }
        if (!fade) return done()
        animate().alpha(0f).setDuration(250).setInterpolator(ease)
            .setListener(object : AnimatorListenerAdapter() {
                override fun onAnimationEnd(animation: Animator) = done()
            }).start()
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        // max-width: 26rem, centred; 20dp at the sides.
        sidePad = max(dp(20), (w - dp(416)) / 2 + dp(20))
        pad()
        // radial-gradient(120% 55% at 50% 0%, accent 14%, transparent 60%)
        val rx = 1.2f * w
        val ry = 0.55f * h
        if (rx > 0 && ry > 0) {
            val soft = withAlpha(look.accent, 0.14f)
            bgPaint.shader = RadialGradient(
                w / 2f, 0f, rx, intArrayOf(soft, Color.TRANSPARENT), floatArrayOf(0f, 0.6f),
                Shader.TileMode.CLAMP,
            ).apply { setLocalMatrix(Matrix().apply { setScale(1f, ry / rx, w / 2f, 0f) }) }
        }
    }

    private fun pad() {
        column.setPadding(sidePad, dp(28) + insetTop, sidePad, dp(24) + insetBottom)
    }

    override fun onDraw(canvas: Canvas) {
        canvas.drawColor(look.page or 0xFF000000.toInt())
        canvas.drawRect(0f, 0f, width.toFloat(), height.toFloat(), bgPaint)
    }

    /** The colour this view paints at (x, y): the page, with the accent glow from the top. */
    fun backdropAt(x: Float, y: Float): Int {
        val page = look.page or 0xFF000000.toInt()
        val rx = 1.2f * width
        val ry = 0.55f * height
        if (rx <= 0f || ry <= 0f) return page
        val dx = (x - width / 2f) / rx
        val dy = y / ry
        val t = kotlin.math.sqrt(dx * dx + dy * dy) / 0.6f
        val a = 0.14f * (Color.alpha(look.accent) / 255f) * (1f - t).coerceIn(0f, 1f)
        fun mix(p: Int, q: Int) = (p + (q - p) * a).toInt()
        return Color.rgb(
            mix(Color.red(page), Color.red(look.accent)),
            mix(Color.green(page), Color.green(look.accent)),
            mix(Color.blue(page), Color.blue(look.accent)),
        )
    }

    // ---- parts ----

    private fun badge(): View {
        val row = LinearLayout(context)
        row.orientation = LinearLayout.HORIZONTAL
        row.gravity = Gravity.CENTER_VERTICAL
        row.setPadding(dp(4), dp(4), dp(12), dp(4))
        row.background = GradientDrawable().apply {
            cornerRadius = dp(999).toFloat()
            setColor(look.surface)
            setStroke(dp(1), look.line)
        }
        val bird = ImageView(context)
        bird.setImageResource(
            when (look.bird) {
                "bunting" -> R.drawable.pm_bird_bunting
                "kingfisher" -> R.drawable.pm_bird_kingfisher
                else -> R.drawable.pm_bird_swallow
            }
        )
        bird.scaleType = ImageView.ScaleType.FIT_CENTER
        row.addView(bird, LinearLayout.LayoutParams(dp(26), dp(26)))
        val dot = View(context)
        dot.background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(0xFF119C72.toInt()) }
        row.addView(dot, LinearLayout.LayoutParams(dp(6), dp(6)).apply { marginStart = dp(6) })
        row.addView(text("PrimoGin", 12f, 800, look.soft), LinearLayout.LayoutParams(WRAP, WRAP).apply { marginStart = dp(6) })
        return row
    }

    private fun headline(): View {
        val flow = WordFlow(context)
        flow.contentDescription = "${look.text.welcome} ${look.text.corner}"
        flow.importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_YES
        listOf(look.text.welcome, look.text.corner).forEachIndexed { line, sentence ->
            sentence.split(' ').filter { it.isNotEmpty() }.forEachIndexed { i, word ->
                val clip = FrameLayout(context) // overflow: hidden, so each word rises from under a line
                val size = 30f
                val padX = (sp(size) * 0.08f).toInt()
                clip.setPadding(padX, 0, padX, 0)
                val tv = text(word, size, 900, look.ink, spacing = -0.04f)
                tv.importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) tv.lineHeight = (sp(size) * 1.18f).toInt()
                tv.translationY = sp(size) * 2f // hidden until the entrance
                clip.addView(tv)
                flow.addView(clip)
                if (i == 0 && line > 0) flow.breaks += flow.childCount - 1
                words += tv
            }
        }
        return flow
    }

    private fun subline() = text(look.text.question, 15f, 600, look.soft).apply {
        gravity = Gravity.CENTER
        setLineSpacing(0f, 1.15f)
    }

    private fun note() = text(look.text.note, 12.5f, 600, look.faint).apply {
        gravity = Gravity.CENTER
        setPadding(0, dp(6), 0, 0)
    }

    private fun text(s: String, size: Float, weight: Int, color: Int, spacing: Float = 0f) =
        TextView(context).apply {
            text = s
            setTextSize(TypedValue.COMPLEX_UNIT_SP, size)
            setTextColor(color)
            includeFontPadding = false
            letterSpacing = spacing
            setWeight(this, weight)
        }

    private fun setWeight(tv: TextView, weight: Int) {
        if (typeface != null) {
            tv.typeface = typeface
            tv.setFontVariationSettings("'wght' $weight")
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            tv.typeface = Typeface.create(Typeface.DEFAULT, min(weight, 900), false)
        } else {
            tv.setTypeface(Typeface.DEFAULT, if (weight >= 600) Typeface.BOLD else Typeface.NORMAL)
        }
    }

    // ---- a card (#425) ----

    private inner class Card(val choice: Choice, title: String, sub: String, go: String) : FrameLayout(context) {
        private val book = choice == Choice.BOOKS
        private val colors = if (book) intArrayOf(0xFF5B47E0.toInt(), 0xFF3D6FF0.toInt(), 0xFF1C9F8C.toInt())
        else intArrayOf(0xFFD9366B.toInt(), 0xFFEE6A3C.toInt(), 0xFFF0B03C.toInt())
        private val blob1 = if (book) Color.argb(166, 190, 170, 255) else Color.argb(153, 255, 170, 200)
        private val blob2 = if (book) Color.argb(128, 80, 230, 200) else Color.argb(140, 255, 220, 120)
        private val fill = Paint(Paint.ANTI_ALIAS_FLAG)
        private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        private val rim = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = dp(1).toFloat()
            color = Color.argb(20, 255, 255, 255)
        }
        private val radius = dp(24).toFloat()
        // Everything the card paints is a round rectangle with a shader, so its
        // corners are round by their shape, not by a clip: on the owner's phone
        // neither the outline clip nor clipPath held while the card faded in,
        // and it showed square until the fade ended (1.5.1 and the test after).
        // The outline stays for the shadow.
        private val box = RectF()
        // The card fades in by itself, not by its view's alpha and translation:
        // on the owner's phone a card whose alpha or translation was animating
        // was drawn square, whatever drew or clipped it (1.5.1 and four test
        // builds), and round as soon as they stood still.
        private var appear = 0f
        private val rise = dp(14).toFloat()
        private val inner = LinearLayout(context)
        private val button = GoButton(go, if (book) 0xFF2A1F8F.toInt() else 0xFF9C2448.toInt())
        private var drift = 0f
        private var drifter: ValueAnimator? = null
        private var glow = 0f
        private var glowX = 0f
        private var glowY = 0f

        init {
            setWillNotDraw(false)
            minimumHeight = dp(176)
            setPadding(dp(18), dp(20), dp(18), dp(20))
            // A/B test (owner's choice, 22/12 23:01): the card is rounded the way
            // the white buttons are, which stay round on his phone: a background
            // drawable with a corner radius, and its outline. readestPM's has a
            // gradient, readestPMG's a plain colour; the card draws nothing else.
            background = (
                if (book) GradientDrawable(GradientDrawable.Orientation.TL_BR, colors)
                else GradientDrawable().apply { setColor(0xFFEE6A3C.toInt()) }
            ).apply {
                cornerRadius = radius
                alpha = 0
            }
            clipToOutline = true
            // The shadow comes once the card has faded in (appearIn).
            elevation = 0f
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                outlineSpotShadowColor = if (book) Color.argb(180, 50, 40, 160) else Color.argb(180, 170, 50, 40)
                outlineAmbientShadowColor = Color.TRANSPARENT
            }
            isClickable = true
            isFocusable = true
            contentDescription = "$title. $sub. $go"

            inner.alpha = 0f
            inner.translationY = rise
            inner.orientation = LinearLayout.VERTICAL
            inner.gravity = Gravity.CENTER_HORIZONTAL
            val t = text(title, 24f, 850, Color.WHITE, spacing = -0.045f)
            t.setShadowLayer(dp(12).toFloat(), 0f, dp(1).toFloat(), Color.argb(64, 20, 10, 80))
            inner.addView(t)
            val s = text(sub, 13.5f, 600, Color.argb(235, 255, 255, 255))
            s.gravity = Gravity.CENTER
            inner.addView(s, LinearLayout.LayoutParams(WRAP, WRAP).apply { topMargin = dp(4) })
            inner.addView(button, LinearLayout.LayoutParams(WRAP, dp(44)).apply { topMargin = dp(14) })
            addView(inner, LayoutParams(WRAP, WRAP, Gravity.CENTER))
            inner.importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
            setOnClickListener { if (entered && !leaving) onChoose(choice) }
        }

        override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
            super.onSizeChanged(w, h, oldw, oldh)
            // linear-gradient(135deg, …): along the diagonal through the centre.
            val half = (w + h) * 0.7071f / 2f
            val cx = w / 2f
            val cy = h / 2f
            val d = half * 0.7071f
            fill.shader = LinearGradient(
                cx - d, cy - d, cx + d, cy + d, colors, floatArrayOf(0f, 0.55f, 1f), Shader.TileMode.CLAMP,
            )
            box.set(0f, 0f, w.toFloat(), h.toFloat())
        }

        fun appearIn(delay: Long) {
            ValueAnimator.ofFloat(0f, 1f).apply {
                duration = 500
                startDelay = delay
                interpolator = ease
                addUpdateListener {
                    appear = it.animatedValue as Float
                    background?.alpha = (255 * appear).toInt()
                    inner.alpha = appear
                    inner.translationY = (1f - appear) * rise
                    invalidate()
                }
                addListener(object : AnimatorListenerAdapter() {
                    override fun onAnimationEnd(animation: Animator) {
                        elevation = dp(14).toFloat()
                    }
                })
                start()
            }
        }

        // A/B test: nothing drawn over the background, which is the card.
        override fun onDraw(canvas: Canvas) = Unit

        @Suppress("unused")
        private fun drawCard(canvas: Canvas) {
            if (appear <= 0f) return
            val w = width.toFloat()
            val h = height.toFloat()
            val a = (255 * appear).toInt()
            fill.alpha = a
            paint.alpha = a
            rim.alpha = (20 * appear).toInt()
            canvas.drawRoundRect(box, radius, radius, fill)
            // The two glows, drifting after the entrance (pmc-drift).
            val t = drift
            blob(canvas, dp(40) + dp(30) * wave(t), dp(20) + dp(18) * wave(t), dp(118).toFloat() * (1f + 0.1f * wave(t)), blob1)
            val t2 = (t + 0.4f) % 1f
            blob(canvas, w - dp(30) - dp(14) * wave(t2), h + dp(26) * wave(t2), dp(108).toFloat(), blob2)
            if (glow > 0f) {
                paint.shader = RadialGradient(
                    glowX, glowY, dp(150).toFloat(),
                    intArrayOf(Color.argb((82 * glow).toInt(), 255, 255, 255), Color.TRANSPARENT),
                    floatArrayOf(0f, 0.7f), Shader.TileMode.CLAMP,
                )
                canvas.drawRoundRect(box, radius, radius, paint)
            }
            // The light from above, and the thin edge.
            paint.shader = LinearGradient(0f, 0f, 0f, h * 0.4f, Color.argb(31, 255, 255, 255), Color.TRANSPARENT, Shader.TileMode.CLAMP)
            canvas.drawRoundRect(box, radius, radius, paint)
            val half = rim.strokeWidth / 2
            canvas.drawRoundRect(RectF(half, half, w - half, h - half), radius, radius, rim)
            cover(canvas, w, h)
        }

        // The corners are covered in the colour of the page behind them, in
        // plain colour. On the owner's phone the card's round rectangles, which
        // carry gradients, came out square until the window was drawn anew (back
        // from the recent apps), whatever drew or clipped them (1.5.1 and five
        // test builds), while the plain white buttons stayed round.
        private val corner = Path()
        private val cornerPaint = Paint(Paint.ANTI_ALIAS_FLAG)
        private val here = IntArray(2)
        private val there = IntArray(2)

        private fun cover(canvas: Canvas, w: Float, h: Float) {
            getLocationInWindow(here)
            this@WelcomeView.getLocationInWindow(there)
            val ox = (here[0] - there[0]).toFloat()
            val oy = (here[1] - there[1]).toFloat()
            for ((cx, cy) in listOf(0f to 0f, w to 0f, 0f to h, w to h)) {
                val sx = if (cx == 0f) 1f else -1f
                val sy = if (cy == 0f) 1f else -1f
                corner.reset()
                corner.moveTo(cx, cy)
                corner.lineTo(cx + sx * radius, cy)
                // The quarter circle of the round corner, back to the edge.
                corner.arcTo(
                    RectF(
                        if (sx > 0) cx else cx - 2 * radius, if (sy > 0) cy else cy - 2 * radius,
                        if (sx > 0) cx + 2 * radius else cx, if (sy > 0) cy + 2 * radius else cy,
                    ),
                    if (sy > 0) 270f else 90f,
                    if (sx * sy > 0) -90f else 90f,
                )
                corner.lineTo(cx, cy + sy * radius)
                corner.close()
                cornerPaint.color = backdropAt(ox + cx, oy + cy)
                canvas.drawPath(corner, cornerPaint)
            }
        }

        private fun wave(t: Float) = (if (t < 0.5f) t * 2 else 2 - t * 2).let { it * it * (3 - 2 * it) }

        private fun blob(canvas: Canvas, x: Float, y: Float, r: Float, color: Int) {
            // The glow outside its circle is transparent (CLAMP), so the card's
            // round rectangle can carry it.
            paint.shader = RadialGradient(x, y, r, intArrayOf(color, color, Color.TRANSPARENT), floatArrayOf(0f, 0.45f, 1f), Shader.TileMode.CLAMP)
            canvas.drawRoundRect(box, radius, radius, paint)
        }

        @SuppressLint("ClickableViewAccessibility")
        override fun onTouchEvent(event: MotionEvent): Boolean {
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    glowX = event.x; glowY = event.y
                    fade(1f)
                    button.animate().scaleX(0.92f).scaleY(0.92f).setDuration(120).setInterpolator(ease).start()
                }
                MotionEvent.ACTION_MOVE -> { glowX = event.x; glowY = event.y; invalidate() }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                    fade(0f)
                    button.animate().scaleX(1f).scaleY(1f).setDuration(500).setInterpolator(bounce).start()
                }
            }
            return super.onTouchEvent(event)
        }

        private fun fade(to: Float) {
            ValueAnimator.ofFloat(glow, to).apply {
                duration = 400
                addUpdateListener { glow = it.animatedValue as Float; invalidate() }
            }.start()
        }

        fun settle() {
            drifter = ValueAnimator.ofFloat(0f, 1f).apply {
                duration = if (book) 24_000 else 30_000
                repeatCount = ValueAnimator.INFINITE
                addUpdateListener { drift = it.animatedValue as Float; invalidate() }
                start()
            }
            button.shine()
        }

        fun stop() {
            drifter?.cancel()
            button.stop()
        }
    }

    // The white button with its shine (pmc-go).
    private inner class GoButton(label: String, color: Int) : LinearLayout(context) {
        private val shinePaint = Paint(Paint.ANTI_ALIAS_FLAG)
        private var shineAt = -1f
        private var shiner: ValueAnimator? = null

        init {
            orientation = HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(20), 0, dp(20), 0)
            setWillNotDraw(false)
            background = GradientDrawable().apply { cornerRadius = dp(99).toFloat(); setColor(Color.WHITE) }
            clipToOutline = true
            elevation = dp(5).toFloat()
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) outlineSpotShadowColor = Color.argb(140, 20, 10, 80)
            addView(text(label, 14f, 800, color))
            addView(Arrow(color), LinearLayout.LayoutParams(dp(13), dp(13)).apply { marginStart = dp(7) })
        }

        override fun onDraw(canvas: Canvas) {
            if (shineAt < 0f) return
            val w = width.toFloat()
            val band = w * 0.5f
            val x = -0.6f * w + shineAt * 1.9f * w
            canvas.save()
            canvas.translate(x, 0f)
            canvas.skew(-0.364f, 0f) // skewX(-20deg)
            shinePaint.shader = LinearGradient(0f, 0f, band, 0f,
                intArrayOf(Color.TRANSPARENT, Color.argb(115, 160, 140, 255), Color.TRANSPARENT), null, Shader.TileMode.CLAMP)
            canvas.drawRect(0f, 0f, band, height.toFloat() * 2, shinePaint)
            canvas.restore()
        }

        // 3.4 s: still for 62% of it, then across.
        fun shine() {
            shiner = ValueAnimator.ofFloat(0f, 1f).apply {
                duration = 3400
                repeatCount = ValueAnimator.INFINITE
                val curve = AccelerateDecelerateInterpolator()
                addUpdateListener {
                    val p = it.animatedValue as Float
                    shineAt = if (p < 0.62f) 0f else curve.getInterpolation((p - 0.62f) / 0.38f)
                    invalidate()
                }
                start()
            }
        }

        fun stop() = shiner?.cancel()
    }

    private inner class Arrow(color: Int) : View(context) {
        private val p = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            this.color = color
            style = Paint.Style.STROKE
            strokeCap = Paint.Cap.ROUND
            strokeJoin = Paint.Join.ROUND
        }

        override fun onDraw(canvas: Canvas) {
            val s = width / 12f
            p.strokeWidth = 2f * s
            canvas.drawPath(Path().apply {
                moveTo(2.5f * s, 6f * s); lineTo(9.5f * s, 6f * s)
                moveTo(6.5f * s, 3f * s); lineTo(9.5f * s, 6f * s); lineTo(6.5f * s, 9f * s)
            }, p)
        }
    }

    /** Words in centred rows; a word in `breaks` starts a new row. */
    private class WordFlow(context: Context) : ViewGroup(context) {
        val breaks = mutableSetOf<Int>()
        private val rows = mutableListOf<IntRange>()

        override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
            val maxW = MeasureSpec.getSize(widthMeasureSpec)
            rows.clear()
            var start = 0
            var rowW = 0
            var height = 0
            var rowH = 0
            for (i in 0 until childCount) {
                val c = getChildAt(i)
                c.measure(MeasureSpec.makeMeasureSpec(0, MeasureSpec.UNSPECIFIED), MeasureSpec.makeMeasureSpec(0, MeasureSpec.UNSPECIFIED))
                if (i > start && (i in breaks || rowW + c.measuredWidth > maxW)) {
                    rows += start until i
                    height += rowH
                    start = i; rowW = 0; rowH = 0
                }
                rowW += c.measuredWidth
                rowH = max(rowH, c.measuredHeight)
            }
            if (childCount > start) { rows += start until childCount; height += rowH }
            setMeasuredDimension(maxW, height)
        }

        override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
            var y = 0
            for (row in rows) {
                val rowW = row.sumOf { getChildAt(it).measuredWidth }
                val rowH = row.maxOf { getChildAt(it).measuredHeight }
                var x = (width - rowW) / 2
                for (i in row) {
                    val c = getChildAt(i)
                    c.layout(x, y, x + c.measuredWidth, y + c.measuredHeight)
                    x += c.measuredWidth
                }
                y += rowH
            }
        }
    }

    // ---- helpers ----

    private fun linear(top: Int = 0, width: Int = WRAP) =
        LinearLayout.LayoutParams(width, WRAP).apply { topMargin = top }

    private fun dp(v: Int) = (v * resources.displayMetrics.density + 0.5f).toInt()
    private fun sp(v: Float) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, v, resources.displayMetrics)

    companion object {
        private const val MATCH = ViewGroup.LayoutParams.MATCH_PARENT
        private const val WRAP = ViewGroup.LayoutParams.WRAP_CONTENT

        private val FONTS = mapOf(
            "bitter" to R.font.pm_bitter, "inter" to R.font.pm_inter, "intervariable" to R.font.pm_inter,
            "literata" to R.font.pm_literata, "merriweather" to R.font.pm_merriweather,
            "notosans" to R.font.pm_notosans, "opensans" to R.font.pm_opensans, "roboto" to R.font.pm_roboto,
            "robotoslab" to R.font.pm_robotoslab, "vollkorn" to R.font.pm_vollkorn,
        )

        /** The page's interface font if the app carries it, else Inter, the app's own; null for the system font. */
        fun fontFor(context: Context, family: String): Typeface? {
            val key = family.lowercase().filter { it.isLetterOrDigit() }
            if (key == "systemui" || key == "system") return null
            return try {
                context.resources.getFont(FONTS[key] ?: R.font.pm_inter)
            } catch (e: Exception) {
                null
            }
        }

        fun withAlpha(color: Int, alpha: Float): Int =
            Color.argb((Color.alpha(color) * alpha).toInt(), Color.red(color), Color.green(color), Color.blue(color))
    }
}
