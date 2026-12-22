package eu.kanade.tachiyomi.ui.home

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathOperation
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation3.runtime.NavKey

/**
 * readestPMG's tab bar in the shape of readestPM's (src/pm/TabBar.tsx, pm.css
 * `.pm-tabs`): a floating rounded bar with a notch, and the current tab's
 * icon in a round bubble of the accent colour over it, its name under it.
 * Mihon's five tabs, in Mihon's order. The screens end above it.
 */
@Composable
internal fun ReadestTabBarHost(
    show: Boolean,
    tabs: List<TopLevelRoute>,
    selected: NavKey?,
    onSelect: (TopLevelRoute) -> Unit,
    badge: @Composable (TopLevelRoute) -> (@Composable () -> Unit)?,
    content: @Composable () -> Unit,
) {
    Column(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        Box(
            Modifier
                .weight(1f)
                .then(if (show) Modifier.consumeWindowInsets(WindowInsets.navigationBars) else Modifier),
        ) {
            content()
        }
        AnimatedVisibility(
            visible = show,
            enter = slideInVertically { it } + fadeIn(),
            exit = slideOutVertically { it } + fadeOut(),
        ) {
            ReadestTabBar(tabs, selected, onSelect, badge)
        }
    }
}

private val BAR = 76.dp
private val BUBBLE = 58.dp
private val NOTCH = 40.dp
private val SIDE = 14.dp

@Composable
private fun ReadestTabBar(
    tabs: List<TopLevelRoute>,
    selected: NavKey?,
    onSelect: (TopLevelRoute) -> Unit,
    badge: @Composable (TopLevelRoute) -> (@Composable () -> Unit)?,
) {
    val colors = MaterialTheme.colorScheme
    val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
    val index = tabs.indexOfFirst { it == selected }.coerceAtLeast(0)
    val place = if (rtl) tabs.size - 1 - index else index
    // The notch and bubble glide to the tab with a little bounce, like readestPM's.
    val at by animateFloatAsState(
        targetValue = place.toFloat(),
        animationSpec = spring(dampingRatio = 0.68f, stiffness = Spring.StiffnessMediumLow),
        label = "tab",
    )
    Box(
        Modifier
            .fillMaxWidth()
            .windowInsetsPadding(WindowInsets.navigationBars)
            .padding(start = SIDE, end = SIDE, bottom = SIDE),
        contentAlignment = Alignment.BottomCenter,
    ) {
        BoxWithConstraints(Modifier.widthIn(max = 480.dp).fillMaxWidth().height(BAR + 36.dp)) {
            val density = LocalDensity.current
            val inner = maxWidth - SIDE * 2
            val slot = inner / tabs.size
            val center = SIDE + slot * (at + 0.5f)
            val bar = colors.surfaceContainer
            Canvas(Modifier.fillMaxWidth().height(BAR).align(Alignment.BottomCenter)) {
                val r = with(density) { 28.dp.toPx() }
                val shape = Path().apply {
                    addRoundRect(RoundRect(0f, 0f, size.width, size.height, CornerRadius(r, r)))
                }
                val notch = Path().apply {
                    val c = Offset(with(density) { center.toPx() }, with(density) { (-4).dp.toPx() })
                    addOval(
                        androidx.compose.ui.geometry.Rect(c, with(density) { NOTCH.toPx() }),
                    )
                }
                drawPath(Path.combine(PathOperation.Difference, shape, notch), bar)
            }
            // The bubble, with the current tab's icon.
            val current = tabs.getOrNull(index)
            if (current != null) {
                val options = current.options(true)
                Box(
                    Modifier
                        .offset { IntOffset((center - BUBBLE / 2).roundToPx(), 6.dp.roundToPx()) }
                        .size(BUBBLE)
                        .clip(CircleShape)
                        .background(colors.primary),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(options.icon, contentDescription = null, tint = colors.onPrimary, modifier = Modifier.size(26.dp))
                }
            }
            Row(
                Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .height(BAR)
                    .padding(horizontal = SIDE),
            ) {
                tabs.forEachIndexed { i, tab ->
                    val on = i == index
                    val options = tab.options(on)
                    Box(
                        Modifier
                            .weight(1f)
                            .fillMaxHeight()
                            .semantics {
                                this.selected = on
                                contentDescription = options.title
                            }
                            .clickable(
                                interactionSource = remember { MutableInteractionSource() },
                                indication = null,
                                role = Role.Tab,
                            ) { onSelect(tab) },
                    ) {
                        if (!on) {
                            Box(Modifier.align(Alignment.TopCenter).padding(top = 18.dp)) {
                                Icon(
                                    options.icon,
                                    contentDescription = null,
                                    tint = colors.onSurfaceVariant,
                                    modifier = Modifier.size(26.dp),
                                )
                                badge(tab)?.let {
                                    Box(Modifier.align(Alignment.TopEnd).offset(x = 10.dp, y = (-6).dp)) { it() }
                                }
                            }
                        }
                        Text(
                            text = options.title,
                            modifier = Modifier
                                .align(Alignment.BottomCenter)
                                .padding(bottom = 9.dp, start = 2.dp, end = 2.dp)
                                .alpha(if (on) 1f else 0f),
                            color = colors.onSurface,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            textAlign = TextAlign.Center,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
            }
        }
    }
}
