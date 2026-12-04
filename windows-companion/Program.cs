using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Media;
using System.Runtime.InteropServices;
using System.Windows.Forms;

namespace CursorLegendsCompanion;

public enum CompanionEffectMode
{
    None,
    Fire,
    Lightning,
    Shadow,
    Ice,
    Galaxy,
    Dragon,
    Anime,
    Sword,
    Neon
}

public enum EffectIntensityPreset
{
    Low,
    Medium,
    High,
    UltraLegendary
}

internal enum ParticleShape
{
    Circle,
    Diamond,
    Spark,
    Star
}

internal static class Win32Overlay
{
    public const int WS_EX_LAYERED = 0x80000;
    public const int WS_EX_TRANSPARENT = 0x20;
    public const int WS_EX_TOOLWINDOW = 0x80;
    public const int WS_EX_TOPMOST = 0x8;
    public const int WS_EX_NOACTIVATE = 0x08000000;

    [StructLayout(LayoutKind.Sequential)]
    public struct POINT { public int X; public int Y; }

    [DllImport("user32.dll")]
    public static extern bool GetCursorPos(out POINT lpPoint);

    [DllImport("user32.dll")]
    public static extern short GetAsyncKeyState(int vKey);
}

internal sealed class Particle
{
    public float X, Y, Vx, Vy, Size, Life, Decay, Angle;
    public Color Color;
    public ParticleShape Shape;
}

internal sealed class TrailPoint
{
    public float X, Y, Life, Speed, HueOffset;
}

internal sealed class ShockwaveRing
{
    public float X, Y, Radius, MaxRadius, Life, Angle;
    public bool IsSlash;
    public Color Color;
}

internal sealed class LightningSegment
{
    public PointF[] Points = Array.Empty<PointF>();
    public float Life;
    public Color Color;
    public float Width;
}

internal sealed class WhipSegment
{
    public float X, Y, PrevX, PrevY;
}

internal sealed class CompanionState
{
    public CompanionEffectMode EffectMode { get; set; } = CompanionEffectMode.Fire;
    public EffectIntensityPreset Preset { get; set; } = EffectIntensityPreset.High;
    public float AnimationSpeed { get; set; } = 1.15f;
    public float GlowIntensity { get; set; } = 1.25f;
    public float ParticleDensity { get; set; } = 1.2f;
    public float TrailLength { get; set; } = 1.25f;
    public float MotionBlur { get; set; } = 1.0f;
    public bool WhipEnabled { get; set; } = true;
    public bool WhipAttackMode { get; set; } = true;
    public bool SoundEnabled { get; set; } = true;
    public bool Paused { get; set; } = false;
    public int WhipNodes { get; set; } = 24;
    public float WhipFlexibility { get; set; } = 0.94f;

    public void ApplyPreset(EffectIntensityPreset preset)
    {
        Preset = preset;
        switch (preset)
        {
            case EffectIntensityPreset.Low:
                AnimationSpeed = 0.85f;
                GlowIntensity = 0.5f;
                ParticleDensity = 0.45f;
                TrailLength = 0.5f;
                MotionBlur = 0.4f;
                break;
            case EffectIntensityPreset.Medium:
                AnimationSpeed = 1.0f;
                GlowIntensity = 0.85f;
                ParticleDensity = 0.85f;
                TrailLength = 0.85f;
                MotionBlur = 0.7f;
                break;
            case EffectIntensityPreset.High:
                AnimationSpeed = 1.15f;
                GlowIntensity = 1.25f;
                ParticleDensity = 1.2f;
                TrailLength = 1.25f;
                MotionBlur = 1.0f;
                break;
            case EffectIntensityPreset.UltraLegendary:
                AnimationSpeed = 1.35f;
                GlowIntensity = 1.8f;
                ParticleDensity = 1.75f;
                TrailLength = 1.75f;
                MotionBlur = 1.4f;
                break;
        }
    }
}

internal static class SynthWhipSound
{
    private static readonly MemoryStream CrackWav = BuildWhipCrackWav();
    private static readonly SoundPlayer Player = new(CrackWav);

    public static void PlayCrack()
    {
        try
        {
            CrackWav.Position = 0;
            Player.Play();
        }
        catch { /* ignore audio device unavailability */ }
    }

    private static MemoryStream BuildWhipCrackWav()
    {
        const int sampleRate = 22050;
        const int samples = sampleRate / 6;
        var ms = new MemoryStream();
        using var bw = new BinaryWriter(ms, System.Text.Encoding.ASCII, leaveOpen: true);

        int dataBytes = samples * 2;
        bw.Write(System.Text.Encoding.ASCII.GetBytes("RIFF"));
        bw.Write(36 + dataBytes);
        bw.Write(System.Text.Encoding.ASCII.GetBytes("WAVEfmt "));
        bw.Write(16);
        bw.Write((short)1);
        bw.Write((short)1);
        bw.Write(sampleRate);
        bw.Write(sampleRate * 2);
        bw.Write((short)2);
        bw.Write((short)16);
        bw.Write(System.Text.Encoding.ASCII.GetBytes("data"));
        bw.Write(dataBytes);

        var rng = new Random(42);
        for (int i = 0; i < samples; i++)
        {
            double t = i / (double)samples;
            double env = t < 0.08 ? t / 0.08 : Math.Exp(-(t - 0.08) * 14.0);
            double sample = ((rng.NextDouble() * 2.0 - 1.0) * 0.85 + Math.Sin(i * 0.45) * 0.15) * env;
            short pcm = (short)Math.Clamp(sample * 24000, short.MinValue, short.MaxValue);
            bw.Write(pcm);
        }
        ms.Position = 0;
        return ms;
    }
}

internal sealed class CompanionSettingsForm : Form
{
    private readonly CompanionState _state;
    private readonly Action _onSync;

    public CompanionSettingsForm(CompanionState state, Action onSync)
    {
        _state = state;
        _onSync = onSync;

        Text = "CURSOR LEGENDS — Windows Companion Control Panel";
        Size = new Size(490, 595);
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(10, 10, 16);
        ForeColor = Color.WhiteSmoke;

        var title = new Label
        {
            Text = "CURSOR LEGENDS Companion",
            Font = new Font("Segoe UI", 13, FontStyle.Bold),
            Location = new Point(22, 16),
            AutoSize = true
        };

        var subtitle = new Label
        {
            Text = "Click-through transparent Windows 10/11 desktop VFX overlay. Sleeps at ~0% CPU when idle.",
            Font = new Font("Segoe UI", 8.5f),
            ForeColor = Color.Silver,
            Location = new Point(22, 44),
            Size = new Size(440, 32)
        };

        var effectLbl = new Label { Text = "System-Wide VFX Theme (10 Modes):", Location = new Point(22, 84), AutoSize = true };
        var effectBox = new ComboBox
        {
            Location = new Point(22, 104),
            Size = new Size(210, 28),
            DropDownStyle = ComboBoxStyle.DropDownList,
            BackColor = Color.FromArgb(24, 24, 34),
            ForeColor = Color.White
        };
        effectBox.Items.AddRange(Enum.GetNames(typeof(CompanionEffectMode)));
        effectBox.SelectedItem = _state.EffectMode.ToString();
        effectBox.SelectedIndexChanged += (_, _) =>
        {
            if (Enum.TryParse<CompanionEffectMode>(effectBox.SelectedItem?.ToString(), out var parsed))
            {
                _state.EffectMode = parsed;
                _onSync();
            }
        };

        var presetLbl = new Label { Text = "Effect Intensity Preset:", Location = new Point(248, 84), AutoSize = true };
        var presetBox = new ComboBox
        {
            Location = new Point(248, 104),
            Size = new Size(210, 28),
            DropDownStyle = ComboBoxStyle.DropDownList,
            BackColor = Color.FromArgb(24, 24, 34),
            ForeColor = Color.White
        };
        presetBox.Items.AddRange(Enum.GetNames(typeof(EffectIntensityPreset)));
        presetBox.SelectedItem = _state.Preset.ToString();

        var densityLbl = new Label { Text = $"Particle Density ({Math.Round(_state.ParticleDensity * 100)}%):", Location = new Point(22, 146), AutoSize = true };
        var densityTrack = new TrackBar
        {
            Minimum = 25,
            Maximum = 200,
            Value = Math.Clamp((int)Math.Round(_state.ParticleDensity * 100), 25, 200),
            Location = new Point(22, 166),
            Size = new Size(210, 34),
            TickFrequency = 25
        };
        densityTrack.ValueChanged += (_, _) =>
        {
            _state.ParticleDensity = densityTrack.Value / 100f;
            densityLbl.Text = $"Particle Density ({densityTrack.Value}%):";
            _onSync();
        };

        var trailLbl = new Label { Text = $"Trail Length ({Math.Round(_state.TrailLength * 100)}%):", Location = new Point(248, 146), AutoSize = true };
        var trailTrack = new TrackBar
        {
            Minimum = 25,
            Maximum = 200,
            Value = Math.Clamp((int)Math.Round(_state.TrailLength * 100), 25, 200),
            Location = new Point(248, 166),
            Size = new Size(210, 34),
            TickFrequency = 25
        };
        trailTrack.ValueChanged += (_, _) =>
        {
            _state.TrailLength = trailTrack.Value / 100f;
            trailLbl.Text = $"Trail Length ({trailTrack.Value}%):";
            _onSync();
        };

        var glowLbl = new Label { Text = $"Glow & Motion Blur ({Math.Round(_state.GlowIntensity * 100)}%):", Location = new Point(22, 212), AutoSize = true };
        var glowTrack = new TrackBar
        {
            Minimum = 20,
            Maximum = 200,
            Value = Math.Clamp((int)Math.Round(_state.GlowIntensity * 100), 20, 200),
            Location = new Point(22, 232),
            Size = new Size(210, 34),
            TickFrequency = 25
        };
        glowTrack.ValueChanged += (_, _) =>
        {
            _state.GlowIntensity = glowTrack.Value / 100f;
            _state.MotionBlur = Math.Clamp(_state.GlowIntensity * 0.8f, 0.2f, 1.5f);
            glowLbl.Text = $"Glow & Motion Blur ({glowTrack.Value}%):";
            _onSync();
        };

        var speedLbl = new Label { Text = $"Animation Speed ({_state.AnimationSpeed:F2}x):", Location = new Point(248, 212), AutoSize = true };
        var speedTrack = new TrackBar
        {
            Minimum = 50,
            Maximum = 200,
            Value = Math.Clamp((int)Math.Round(_state.AnimationSpeed * 100), 50, 200),
            Location = new Point(248, 232),
            Size = new Size(210, 34),
            TickFrequency = 25
        };
        speedTrack.ValueChanged += (_, _) =>
        {
            _state.AnimationSpeed = speedTrack.Value / 100f;
            speedLbl.Text = $"Animation Speed ({_state.AnimationSpeed:F2}x):";
            _onSync();
        };

        presetBox.SelectedIndexChanged += (_, _) =>
        {
            if (Enum.TryParse<EffectIntensityPreset>(presetBox.SelectedItem?.ToString(), out var parsed))
            {
                _state.ApplyPreset(parsed);
                densityTrack.Value = Math.Clamp((int)Math.Round(_state.ParticleDensity * 100), 25, 200);
                trailTrack.Value = Math.Clamp((int)Math.Round(_state.TrailLength * 100), 25, 200);
                glowTrack.Value = Math.Clamp((int)Math.Round(_state.GlowIntensity * 100), 20, 200);
                speedTrack.Value = Math.Clamp((int)Math.Round(_state.AnimationSpeed * 100), 50, 200);
                _onSync();
            }
        };

        var whipChk = new CheckBox
        {
            Text = "Enable Realistic Leather Whip Overlay",
            Checked = _state.WhipEnabled,
            Location = new Point(22, 284),
            AutoSize = true
        };
        whipChk.CheckedChanged += (_, _) => { _state.WhipEnabled = whipChk.Checked; _onSync(); };

        var modeChk = new CheckBox
        {
            Text = "WHIP MODE (Hold Left-Click to Charge, Release to Strike)",
            Checked = _state.WhipAttackMode,
            Location = new Point(22, 312),
            AutoSize = true
        };
        modeChk.CheckedChanged += (_, _) => { _state.WhipAttackMode = modeChk.Checked; _onSync(); };

        var soundChk = new CheckBox
        {
            Text = "Enable Bullwhip & Impact Sound Effects",
            Checked = _state.SoundEnabled,
            Location = new Point(22, 340),
            AutoSize = true
        };
        soundChk.CheckedChanged += (_, _) => { _state.SoundEnabled = soundChk.Checked; _onSync(); };

        var lenLbl = new Label { Text = $"Whip Length ({_state.WhipNodes} segments):", Location = new Point(22, 378), AutoSize = true };
        var lenTrack = new TrackBar
        {
            Minimum = 14,
            Maximum = 34,
            Value = _state.WhipNodes,
            Location = new Point(22, 400),
            Size = new Size(436, 36),
            TickFrequency = 4
        };
        lenTrack.ValueChanged += (_, _) =>
        {
            _state.WhipNodes = lenTrack.Value;
            lenLbl.Text = $"Whip Length ({_state.WhipNodes} segments):";
            _onSync();
        };

        var toggleRunBtn = new Button
        {
            Text = _state.Paused ? "Start Overlay" : "Pause Overlay (0% CPU)",
            Location = new Point(22, 464),
            Size = new Size(210, 38),
            FlatStyle = FlatStyle.Flat,
            BackColor = _state.Paused ? Color.FromArgb(22, 163, 74) : Color.FromArgb(220, 38, 38),
            ForeColor = Color.White,
            Font = new Font("Segoe UI", 9, FontStyle.Bold)
        };
        toggleRunBtn.Click += (_, _) =>
        {
            _state.Paused = !_state.Paused;
            toggleRunBtn.Text = _state.Paused ? "Start Overlay" : "Pause Overlay (0% CPU)";
            toggleRunBtn.BackColor = _state.Paused ? Color.FromArgb(22, 163, 74) : Color.FromArgb(220, 38, 38);
            _onSync();
        };

        var hideBtn = new Button
        {
            Text = "Minimize to Tray",
            Location = new Point(248, 464),
            Size = new Size(210, 38),
            FlatStyle = FlatStyle.Flat,
            BackColor = Color.FromArgb(32, 32, 44),
            ForeColor = Color.White
        };
        hideBtn.Click += (_, _) => Hide();

        Controls.AddRange(new Control[]
        {
            title, subtitle,
            effectLbl, effectBox, presetLbl, presetBox,
            densityLbl, densityTrack, trailLbl, trailTrack,
            glowLbl, glowTrack, speedLbl, speedTrack,
            whipChk, modeChk, soundChk,
            lenLbl, lenTrack, toggleRunBtn, hideBtn
        });

        FormClosing += (_, args) =>
        {
            if (args.CloseReason == CloseReason.UserClosing)
            {
                args.Cancel = true;
                Hide();
            }
        };
    }
}

internal sealed class OverlayForm : Form
{
    private readonly System.Windows.Forms.Timer _timer;
    private readonly NotifyIcon _trayIcon;
    private readonly CompanionState _state = new();
    private readonly CompanionSettingsForm _settingsForm;
    private readonly List<Particle> _particles = new();
    private readonly List<TrailPoint> _trail = new();
    private readonly List<ShockwaveRing> _shockwaves = new();
    private readonly List<LightningSegment> _arcs = new();
    private readonly List<WhipSegment> _whip = new();
    private readonly Random _rng = new();

    private int _prevMouseX, _prevMouseY;
    private bool _wasLeftDown = false;
    private bool _isCharging = false;
    private float _chargeAmount = 0f;
    private int _chargeStartX, _chargeStartY;
    private int _idleFrames = 0;
    private int _crackCooldown = 0;
    private int _lastNodeCount = 0;
    private int _tickCounter = 0;

    public OverlayForm(bool startMinimized = false)
    {
        var bounds = SystemInformation.VirtualScreen;
        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        TopMost = true;
        StartPosition = FormStartPosition.Manual;
        Bounds = bounds;
        BackColor = Color.Black;
        TransparencyKey = Color.Black; // Click-through dark chroma key
        DoubleBuffered = true;

        Win32Overlay.GetCursorPos(out var pt);
        _prevMouseX = pt.X;
        _prevMouseY = pt.Y;
        RebuildWhip(pt.X - Bounds.Left, pt.Y - Bounds.Top);

        _settingsForm = new CompanionSettingsForm(_state, OnSettingsSynced);

        var menu = new ContextMenuStrip();
        menu.Items.Add("Open Companion Settings...", null, (_, _) => ShowSettingsWindow());
        menu.Items.Add(new ToolStripSeparator());

        var themeMenu = new ToolStripMenuItem("VFX Theme (10 Modes)");
        foreach (CompanionEffectMode mode in Enum.GetValues(typeof(CompanionEffectMode)))
        {
            var captured = mode;
            themeMenu.DropDownItems.Add(mode.ToString(), null, (_, _) => { _state.EffectMode = captured; Invalidate(); });
        }
        menu.Items.Add(themeMenu);

        var presetMenu = new ToolStripMenuItem("Intensity Preset");
        foreach (EffectIntensityPreset preset in Enum.GetValues(typeof(EffectIntensityPreset)))
        {
            var captured = preset;
            presetMenu.DropDownItems.Add(preset.ToString(), null, (_, _) => { _state.ApplyPreset(captured); Invalidate(); });
        }
        menu.Items.Add(presetMenu);
        menu.Items.Add(new ToolStripSeparator());

        var whipToggle = new ToolStripMenuItem("Enable Leather Whip Overlay") { Checked = _state.WhipEnabled, CheckOnClick = true };
        whipToggle.CheckedChanged += (_, _) => _state.WhipEnabled = whipToggle.Checked;
        menu.Items.Add(whipToggle);

        var soundToggle = new ToolStripMenuItem("Enable Whip Sound Effects") { Checked = _state.SoundEnabled, CheckOnClick = true };
        soundToggle.CheckedChanged += (_, _) => _state.SoundEnabled = soundToggle.Checked;
        menu.Items.Add(soundToggle);

        var pauseToggle = new ToolStripMenuItem("Pause Overlay (0% CPU)") { Checked = false, CheckOnClick = true };
        pauseToggle.CheckedChanged += (_, _) =>
        {
            _state.Paused = pauseToggle.Checked;
            OnSettingsSynced();
        };
        menu.Items.Add(pauseToggle);

        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("Exit CURSOR LEGENDS Companion", null, (_, _) => Application.Exit());

        _trayIcon = new NotifyIcon
        {
            Icon = SystemIcons.Application,
            Text = "CURSOR LEGENDS Companion (Click-Through Overlay)",
            Visible = true,
            ContextMenuStrip = menu
        };
        _trayIcon.DoubleClick += (_, _) => ShowSettingsWindow();

        if (!startMinimized)
        {
            Shown += (_, _) => _settingsForm.Show();
        }

        _timer = new System.Windows.Forms.Timer { Interval = 16 }; // ~60 FPS active, auto-sleeps on idle
        _timer.Tick += OnTick;
        _timer.Start();
    }

    protected override CreateParams CreateParams
    {
        get
        {
            var cp = base.CreateParams;
            cp.ExStyle |= Win32Overlay.WS_EX_LAYERED
                        | Win32Overlay.WS_EX_TRANSPARENT
                        | Win32Overlay.WS_EX_TOOLWINDOW
                        | Win32Overlay.WS_EX_TOPMOST
                        | Win32Overlay.WS_EX_NOACTIVATE;
            return cp;
        }
    }

    private void ShowSettingsWindow()
    {
        if (!_settingsForm.Visible) _settingsForm.Show();
        _settingsForm.BringToFront();
    }

    private void OnSettingsSynced()
    {
        if (_state.Paused)
        {
            _particles.Clear();
            _shockwaves.Clear();
            _trail.Clear();
            _arcs.Clear();
            Invalidate();
        }
        else if (_lastNodeCount != _state.WhipNodes)
        {
            Win32Overlay.GetCursorPos(out var pt);
            RebuildWhip(pt.X - Bounds.Left, pt.Y - Bounds.Top);
        }
    }

    private void RebuildWhip(int x, int y)
    {
        _whip.Clear();
        _lastNodeCount = _state.WhipNodes;
        for (int i = 0; i < _state.WhipNodes; i++)
        {
            _whip.Add(new WhipSegment { X = x + i * 7, Y = y + i * 7, PrevX = x + i * 7, PrevY = y + i * 7 });
        }
    }

    private void OnTick(object? sender, EventArgs e)
    {
        if (_state.Paused) return;
        _tickCounter++;

        Win32Overlay.GetCursorPos(out var pt);
        int localX = pt.X - Bounds.Left;
        int localY = pt.Y - Bounds.Top;
        int prevLocalX = _prevMouseX - Bounds.Left;
        int prevLocalY = _prevMouseY - Bounds.Top;
        int dx = pt.X - _prevMouseX;
        int dy = pt.Y - _prevMouseY;
        float speed = MathF.Sqrt(dx * dx + dy * dy);
        _prevMouseX = pt.X;
        _prevMouseY = pt.Y;

        bool leftDown = (Win32Overlay.GetAsyncKeyState(0x01) & 0x8000) != 0;
        bool pressedThisTick = leftDown && !_wasLeftDown;
        bool releasedThisTick = !leftDown && _wasLeftDown;
        _wasLeftDown = leftDown;

        if (_crackCooldown > 0) _crackCooldown--;

        if (_state.WhipEnabled && _state.WhipAttackMode)
        {
            if (pressedThisTick)
            {
                _isCharging = true;
                _chargeAmount = 0f;
                _chargeStartX = localX;
                _chargeStartY = localY;
            }
            else if (_isCharging && leftDown)
            {
                _chargeAmount = MathF.Min(1f, _chargeAmount + 0.035f);
            }
            else if (_isCharging && releasedThisTick)
            {
                _isCharging = false;
                ExecuteWhipStrike(localX - _chargeStartX, localY - _chargeStartY);
            }
        }

        if (speed > 1.2f || pressedThisTick || releasedThisTick || _isCharging) _idleFrames = 0;
        else _idleFrames++;

        // Auto-sleep to near 0% CPU/GPU when desktop is idle
        if (_idleFrames > 45 && _particles.Count == 0 && _shockwaves.Count == 0 && _trail.Count == 0 && _arcs.Count == 0 && !_state.WhipEnabled)
        {
            return;
        }

        if (_state.EffectMode != CompanionEffectMode.None && (speed > 2.0f || pressedThisTick))
        {
            int maxTrail = Math.Max(8, (int)MathF.Round(24 * _state.TrailLength));
            _trail.Add(new TrailPoint
            {
                X = localX,
                Y = localY,
                Life = 1f,
                Speed = speed,
                HueOffset = (_tickCounter * 9) % 360
            });
            while (_trail.Count > maxTrail) _trail.RemoveAt(0);

            int baseCount = pressedThisTick ? 14 : (speed > 16f ? 4 : 2);
            int scaledCount = Math.Max(1, (int)MathF.Round(baseCount * _state.ParticleDensity));
            SpawnParticles(localX, localY, scaledCount);

            if ((_state.EffectMode == CompanionEffectMode.Lightning || _state.EffectMode == CompanionEffectMode.Anime) && speed > 10f)
            {
                SpawnLightningBolt(prevLocalX, prevLocalY, localX + _rng.Next(-10, 11), localY + _rng.Next(-10, 11), GetEffectAccent(), 1.8f);
            }

            if (pressedThisTick)
            {
                _shockwaves.Add(new ShockwaveRing
                {
                    X = localX,
                    Y = localY,
                    Radius = 6f,
                    MaxRadius = 48f * Math.Clamp(_state.GlowIntensity, 0.7f, 1.8f),
                    Life = 1f,
                    IsSlash = _state.EffectMode == CompanionEffectMode.Sword,
                    Angle = MathF.Atan2(dy, dx),
                    Color = GetEffectAccent()
                });
                if (_state.EffectMode == CompanionEffectMode.Lightning || _state.EffectMode == CompanionEffectMode.Dragon)
                {
                    for (int k = 0; k < 4; k++)
                    {
                        double a = (Math.PI * 2 * k) / 4.0 + _rng.NextDouble() * 0.6;
                        SpawnLightningBolt(localX, localY, localX + (float)Math.Cos(a) * 44f, localY + (float)Math.Sin(a) * 44f, GetEffectAccent(), 2.2f);
                    }
                }
            }
        }

        if (_state.WhipEnabled)
        {
            StepWhip(localX, localY);
        }

        float decayStep = 0.055f / Math.Max(0.35f, _state.TrailLength);
        for (int i = _trail.Count - 1; i >= 0; i--)
        {
            _trail[i].Life -= decayStep;
            if (_trail[i].Life <= 0f) _trail.RemoveAt(i);
        }

        for (int i = _particles.Count - 1; i >= 0; i--)
        {
            var p = _particles[i];
            p.X += p.Vx;
            p.Y += p.Vy;
            p.Life -= p.Decay;
            if (p.Life <= 0f) _particles.RemoveAt(i);
        }

        for (int i = _shockwaves.Count - 1; i >= 0; i--)
        {
            var sw = _shockwaves[i];
            sw.Life -= 0.075f * _state.AnimationSpeed;
            sw.Radius = 6f + (sw.MaxRadius - 6f) * (1f - sw.Life * sw.Life);
            if (sw.Life <= 0f) _shockwaves.RemoveAt(i);
        }

        for (int i = _arcs.Count - 1; i >= 0; i--)
        {
            _arcs[i].Life -= 0.11f * _state.AnimationSpeed;
            if (_arcs[i].Life <= 0f) _arcs.RemoveAt(i);
        }

        Invalidate();
    }

    private Color GetEffectAccent() => _state.EffectMode switch
    {
        CompanionEffectMode.Fire => Color.OrangeRed,
        CompanionEffectMode.Lightning => Color.DeepSkyBlue,
        CompanionEffectMode.Shadow => Color.MediumPurple,
        CompanionEffectMode.Ice => Color.Cyan,
        CompanionEffectMode.Galaxy => Color.MediumSlateBlue,
        CompanionEffectMode.Dragon => Color.Orange,
        CompanionEffectMode.Anime => Color.HotPink,
        CompanionEffectMode.Sword => Color.LightSteelBlue,
        CompanionEffectMode.Neon => Color.DeepPink,
        _ => Color.Crimson
    };

    private static Color ColorFromHsl(float hue)
    {
        float h = (hue % 360f) / 60f;
        int i = (int)Math.Floor(h);
        float f = h - i;
        int q = (int)((1 - f) * 255);
        int t = (int)(f * 255);
        return i switch
        {
            0 => Color.FromArgb(255, t, 40),
            1 => Color.FromArgb(q, 255, 40),
            2 => Color.FromArgb(40, 255, t),
            3 => Color.FromArgb(40, q, 255),
            4 => Color.FromArgb(t, 40, 255),
            _ => Color.FromArgb(255, 40, q)
        };
    }

    private void SpawnLightningBolt(float x1, float y1, float x2, float y2, Color color, float width)
    {
        const int segs = 6;
        var pts = new PointF[segs + 1];
        pts[0] = new PointF(x1, y1);
        for (int i = 1; i < segs; i++)
        {
            float t = i / (float)segs;
            pts[i] = new PointF(
                x1 + (x2 - x1) * t + (float)(_rng.NextDouble() - 0.5) * 16f,
                y1 + (y2 - y1) * t + (float)(_rng.NextDouble() - 0.5) * 16f
            );
        }
        pts[segs] = new PointF(x2, y2);
        _arcs.Add(new LightningSegment { Points = pts, Life = 1f, Color = color, Width = width });
        while (_arcs.Count > 24) _arcs.RemoveAt(0);
    }

    private void ExecuteWhipStrike(int aimDx, int aimDy)
    {
        float mag = MathF.Sqrt(aimDx * aimDx + aimDy * aimDy);
        float ux = mag > 10 ? aimDx / mag : 0.72f;
        float uy = mag > 10 ? aimDy / mag : 0.69f;
        float power = (0.65f + _chargeAmount * 1.15f) * (0.75f + _state.AnimationSpeed * 0.25f);
        _chargeAmount = 0f;

        for (int i = 1; i < _whip.Count; i++)
        {
            float t = i / (float)(_whip.Count - 1);
            float amp = (14f + 32f * t * t) * power;
            _whip[i].PrevX = _whip[i].X - ux * amp * 0.4f;
            _whip[i].PrevY = _whip[i].Y - uy * amp * 0.4f;
        }

        var tip = _whip[^1];
        _shockwaves.Add(new ShockwaveRing { X = tip.X, Y = tip.Y, Radius = 8f, MaxRadius = 56f, Life = 1f, Color = Color.Crimson });
        if (_state.SoundEnabled && _crackCooldown == 0)
        {
            _crackCooldown = 14;
            SynthWhipSound.PlayCrack();
        }
    }

    private void SpawnParticles(int x, int y, int count)
    {
        float spdScale = _state.AnimationSpeed;
        int maxParticles = (int)(190 * _state.ParticleDensity + 60);

        for (int i = 0; i < count; i++)
        {
            double ang = _rng.NextDouble() * Math.PI * 2;
            float spd = (0.8f + (float)_rng.NextDouble() * 2.4f) * spdScale;

            Color color;
            ParticleShape shape = ParticleShape.Circle;
            float vx = MathF.Cos((float)ang) * spd;
            float vy = MathF.Sin((float)ang) * spd;

            switch (_state.EffectMode)
            {
                case CompanionEffectMode.Fire:
                    color = i % 3 == 0 ? Color.Gold : (i % 2 == 0 ? Color.OrangeRed : Color.Red);
                    vy = -MathF.Abs(spd) - 0.8f;
                    break;
                case CompanionEffectMode.Dragon:
                    color = i % 3 == 0 ? Color.Gold : (i % 2 == 0 ? Color.Crimson : Color.DarkOrange);
                    shape = i % 3 == 0 ? ParticleShape.Diamond : ParticleShape.Circle;
                    vy = -MathF.Abs(spd) * 0.85f - 0.6f;
                    break;
                case CompanionEffectMode.Lightning:
                    color = _rng.Next(2) == 0 ? Color.DeepSkyBlue : Color.LightCyan;
                    shape = ParticleShape.Spark;
                    vx *= 1.6f;
                    vy *= 1.6f;
                    break;
                case CompanionEffectMode.Shadow:
                    color = i % 3 == 0 ? Color.MediumPurple : (i % 2 == 0 ? Color.Indigo : Color.FromArgb(48, 48, 56));
                    break;
                case CompanionEffectMode.Ice:
                    color = i % 3 == 0 ? Color.White : (i % 2 == 0 ? Color.Cyan : Color.SkyBlue);
                    shape = ParticleShape.Diamond;
                    vy = MathF.Abs(vy) * 0.6f + 0.5f;
                    break;
                case CompanionEffectMode.Galaxy:
                    color = i % 3 == 0 ? Color.Lavender : (i % 2 == 0 ? Color.MediumPurple : Color.DeepSkyBlue);
                    shape = i % 2 == 0 ? ParticleShape.Star : ParticleShape.Circle;
                    break;
                case CompanionEffectMode.Anime:
                    color = i % 2 == 0 ? Color.HotPink : Color.DeepSkyBlue;
                    shape = i % 2 == 0 ? ParticleShape.Star : ParticleShape.Spark;
                    break;
                case CompanionEffectMode.Sword:
                    color = i % 2 == 0 ? Color.WhiteSmoke : Color.SkyBlue;
                    shape = ParticleShape.Spark;
                    vx *= 1.8f;
                    vy *= 1.8f;
                    break;
                case CompanionEffectMode.Neon:
                    color = ColorFromHsl((_tickCounter * 12 + i * 35) % 360);
                    break;
                default:
                    color = Color.Crimson;
                    break;
            }

            _particles.Add(new Particle
            {
                X = x + _rng.Next(-6, 7),
                Y = y + _rng.Next(-6, 7),
                Vx = vx,
                Vy = vy,
                Size = 2.4f + (float)_rng.NextDouble() * 3.1f,
                Life = 1.0f,
                Decay = 0.042f * spdScale,
                Angle = (float)ang,
                Color = color,
                Shape = shape
            });
        }
        while (_particles.Count > maxParticles) _particles.RemoveAt(0);
    }

    private void StepWhip(int handleX, int handleY)
    {
        if (_whip.Count == 0) return;

        _whip[0].X = handleX;
        _whip[0].Y = handleY;
        _whip[0].PrevX = handleX;
        _whip[0].PrevY = handleY;

        for (int i = 1; i < _whip.Count; i++)
        {
            var seg = _whip[i];
            float vx = (seg.X - seg.PrevX) * _state.WhipFlexibility;
            float vy = (seg.Y - seg.PrevY) * _state.WhipFlexibility;
            seg.PrevX = seg.X;
            seg.PrevY = seg.Y;
            seg.X += vx;
            seg.Y += vy + 0.38f;
        }

        const float segLen = 9.5f;
        for (int iter = 0; iter < 10; iter++)
        {
            _whip[0].X = handleX;
            _whip[0].Y = handleY;
            for (int i = 0; i < _whip.Count - 1; i++)
            {
                var a = _whip[i];
                var b = _whip[i + 1];
                float dx = b.X - a.X;
                float dy = b.Y - a.Y;
                float d = MathF.Sqrt(dx * dx + dy * dy);
                if (d < 0.001f) continue;
                float diff = (d - segLen) / d;
                if (i == 0)
                {
                    b.X -= dx * diff;
                    b.Y -= dy * diff;
                }
                else
                {
                    a.X += dx * diff * 0.45f;
                    a.Y += dy * diff * 0.45f;
                    b.X -= dx * diff * 0.55f;
                    b.Y -= dy * diff * 0.55f;
                }
            }
        }

        var tip = _whip[^1];
        float tipSpeed = MathF.Sqrt(MathF.Pow(tip.X - tip.PrevX, 2) + MathF.Pow(tip.Y - tip.PrevY, 2));
        if (tipSpeed > 25f && _crackCooldown == 0 && !_isCharging)
        {
            _crackCooldown = 16;
            tip.PrevX = tip.X + (tip.X - tip.PrevX) * 0.35f; // Natural recoil
            tip.PrevY = tip.Y + (tip.Y - tip.PrevY) * 0.35f;
            _shockwaves.Add(new ShockwaveRing { X = tip.X, Y = tip.Y, Radius = 5f, MaxRadius = 48f, Life = 1f, Color = Color.OrangeRed });
            if (_state.SoundEnabled) SynthWhipSound.PlayCrack();
        }
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        if (_state.Paused) return;
        var g = e.Graphics;
        g.SmoothingMode = SmoothingMode.AntiAlias;

        // Motion-blur & glowing ribbon trail
        if (_trail.Count > 1 && _state.TrailLength > 0.1f)
        {
            Color accent = GetEffectAccent();
            for (int i = 1; i < _trail.Count; i++)
            {
                var a = _trail[i - 1];
                var b = _trail[i];
                int alpha = Math.Clamp((int)(b.Life * 145 * Math.Min(1.5f, _state.GlowIntensity)), 8, 220);
                Color segColor = _state.EffectMode == CompanionEffectMode.Neon
                    ? ColorFromHsl(b.HueOffset + i * 10f)
                    : accent;
                float width = Math.Max(1.3f, (2.2f + b.Speed * 0.11f * _state.MotionBlur) * b.Life);
                using var pen = new Pen(Color.FromArgb(alpha, segColor), width)
                {
                    StartCap = LineCap.Round,
                    EndCap = LineCap.Round
                };
                g.DrawLine(pen, a.X, a.Y, b.X, b.Y);
            }
        }

        foreach (var sw in _shockwaves)
        {
            int alpha = Math.Clamp((int)(sw.Life * 200), 8, 225);
            using var pen = new Pen(Color.FromArgb(alpha, sw.Color), 2.3f);
            if (sw.IsSlash)
            {
                float deg = sw.Angle * (180f / MathF.PI);
                g.DrawArc(pen, sw.X - sw.Radius, sw.Y - sw.Radius, sw.Radius * 2, sw.Radius * 2, deg - 55f, 110f);
            }
            else
            {
                g.DrawEllipse(pen, sw.X - sw.Radius, sw.Y - sw.Radius, sw.Radius * 2, sw.Radius * 2);
            }
        }

        foreach (var arc in _arcs)
        {
            if (arc.Points.Length < 2) continue;
            int alpha = Math.Clamp((int)(arc.Life * 235), 10, 240);
            using var pen = new Pen(Color.FromArgb(alpha, arc.Color), arc.Width);
            g.DrawLines(pen, arc.Points);
        }

        foreach (var p in _particles)
        {
            int alpha = Math.Clamp((int)(p.Life * 255), 10, 255);
            float r = Math.Max(0.8f, p.Size * p.Life);

            if (p.Shape == ParticleShape.Spark)
            {
                using var pen = new Pen(Color.FromArgb(alpha, p.Color), Math.Max(1f, r * 0.65f));
                g.DrawLine(pen, p.X, p.Y, p.X - p.Vx * (2.2f + _state.MotionBlur), p.Y - p.Vy * (2.2f + _state.MotionBlur));
            }
            else if (p.Shape == ParticleShape.Diamond || p.Shape == ParticleShape.Star)
            {
                using var brush = new SolidBrush(Color.FromArgb(alpha, p.Color));
                var pts = new[]
                {
                    new PointF(p.X, p.Y - r * 1.25f),
                    new PointF(p.X + r * 0.85f, p.Y),
                    new PointF(p.X, p.Y + r * 1.25f),
                    new PointF(p.X - r * 0.85f, p.Y)
                };
                g.FillPolygon(brush, pts);
            }
            else
            {
                using var brush = new SolidBrush(Color.FromArgb(alpha, p.Color));
                g.FillEllipse(brush, p.X - r, p.Y - r, r * 2, r * 2);
            }
        }

        if (_state.WhipEnabled && _whip.Count > 2)
        {
            // Braided dark brown leather whip + crimson cracker tip
            for (int i = 0; i < _whip.Count - 1; i++)
            {
                float t = i / (float)(_whip.Count - 1);
                float width = Math.Max(1.3f, 6.8f * (1f - t * 0.82f));
                Color baseCrevice = t > 0.88f ? Color.DarkRed : Color.FromArgb(30, 14, 7);
                Color leatherMid = t > 0.88f ? Color.Crimson : (i % 2 == 0 ? Color.FromArgb(105, 55, 25) : Color.FromArgb(78, 38, 16));

                using var outerPen = new Pen(baseCrevice, width + 1.4f) { StartCap = LineCap.Round, EndCap = LineCap.Round };
                g.DrawLine(outerPen, _whip[i].X, _whip[i].Y, _whip[i + 1].X, _whip[i + 1].Y);

                using var innerPen = new Pen(leatherMid, width * 0.78f) { StartCap = LineCap.Round, EndCap = LineCap.Round };
                g.DrawLine(innerPen, _whip[i].X, _whip[i].Y, _whip[i + 1].X, _whip[i + 1].Y);
            }

            // Detailed handle + bronze ferrule at root
            var h0 = _whip[0];
            var h1 = _whip[1];
            float ang = MathF.Atan2(h1.Y - h0.Y, h1.X - h0.X) * (180f / MathF.PI);
            var saved = g.Save();
            g.TranslateTransform(h0.X, h0.Y);
            g.RotateTransform(ang);
            using var handleBrush = new SolidBrush(Color.FromArgb(74, 35, 17));
            using var bronzeBrush = new SolidBrush(Color.Goldenrod);
            g.FillRectangle(handleBrush, -14, -4, 22, 8);
            g.FillRectangle(bronzeBrush, 6, -4.5f, 5, 9);
            g.Restore(saved);
        }
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing)
        {
            _timer.Dispose();
            _trayIcon.Dispose();
            _settingsForm.Dispose();
        }
        base.Dispose(disposing);
    }
}

internal static class Program
{
    [STAThread]
    private static void Main(string[] args)
    {
        bool minimized = Array.Exists(args, a => a.Equals("--minimized", StringComparison.OrdinalIgnoreCase));
        ApplicationConfiguration.Initialize();
        Application.Run(new OverlayForm(minimized));
    }
}
