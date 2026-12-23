"""Vertical 1080x1920 @ 30fps Manim Community template for @ZenkuroAnime power-scaling explainers.

Render:
    manim -pqh studio/manim_power_scale.py PowerScaleScene --resolution 1080,1920 --fps 30
"""

from manim import (
    DOWN,
    LEFT,
    RIGHT,
    UP,
    BarChart,
    Create,
    FadeIn,
    FadeOut,
    Scene,
    Text,
    VGroup,
    Write,
    config,
)

# Enforce YouTube Shorts vertical contract (1080x1920 @ 30fps)
config.frame_width = 9
config.frame_height = 16
config.pixel_width = 1080
config.pixel_height = 1920
config.frame_rate = 30
config.background_color = "#080A12"


class PowerScaleScene(Scene):
    def construct(self):
        # Safe-zone headline (top inside y >= 230px equivalent)
        hook = Text("TRUE POWER GAP", font_size=64, weight="BOLD", color="#FFFFFF")
        hook.move_to(UP * 5.2)

        sub = Text("SPEED  •  IQ  •  HAX", font_size=28, color="#FFCC66")
        sub.next_to(hook, DOWN, buff=0.35)

        chart = BarChart(
            values=[68, 84, 100],
            bar_names=["#3", "#2", "#1"],
            y_range=[0, 110, 25],
            x_length=6.4,
            y_length=6.0,
            bar_colors=["#334155", "#FF2D38", "#FFCC66"],
            axis_config={"color": "#94A3B8", "stroke_width": 3},
        )
        chart.move_to(DOWN * 0.4)

        footer = Text("WHO TAKES #1?", font_size=40, weight="BOLD", color="#FF2D38")
        footer.move_to(DOWN * 4.5)

        # Beat 0: 0.0-1.7s hook slam
        self.play(FadeIn(hook, scale=1.18), run_time=0.45)
        self.play(Write(sub), run_time=0.65)
        self.wait(0.6)

        # Beat 1: Reveal animated comparison bars
        self.play(Create(chart), run_time=1.8)
        self.wait(0.8)

        # Beat 2: Debate prompt inside lower safe zone (above y=1460px bar)
        self.play(FadeIn(footer, shift=UP * 0.25), run_time=0.55)
        self.wait(2.2)

        self.play(FadeOut(VGroup(hook, sub, chart, footer)), run_time=0.35)
