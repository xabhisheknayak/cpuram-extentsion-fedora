import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import St from 'gi://St';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';

import {
    computeCpuPercent,
    parseCpuStat,
    parseMemInfo,
    readFileAsync,
} from './stats.js';

const POLL_INTERVAL_SECONDS = 2;

function createMetricLabel(text, styleClass) {
    const label = new St.Label({
        style_class: styleClass,
        text,
        x_expand: true,
        y_expand: true,
        x_align: Clutter.ActorAlign.CENTER,
        y_align: Clutter.ActorAlign.CENTER,
    });
    label.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;
    return label;
}

function createMetricGroup(titleText, extraClass) {
    const layout = new Clutter.BoxLayout({
        orientation: Clutter.Orientation.HORIZONTAL,
    });
    const container = new St.Widget({
        style_class: `cpu-ram-group ${extraClass}`,
        layout_manager: layout,
        x_expand: true,
        x_align: Clutter.ActorAlign.CENTER,
        y_align: Clutter.ActorAlign.CENTER,
    });
    const title = createMetricLabel(titleText, 'cpu-ram-title');
    const value = createMetricLabel('--%', 'cpu-ram-value');

    container.add_child(title);
    container.add_child(value);

    return {container, layout, value};
}

class CpuRamIndicator extends PanelMenu.Button {
    static {
        GObject.registerClass(this);
    }

    constructor() {
        super(0.0, 'CPU & RAM Monitor');

        this.reactive = false;
        this.can_focus = false;

        this._rootLayout = new Clutter.BoxLayout({
            orientation: Clutter.Orientation.HORIZONTAL,
        });
        this._root = new St.Widget({
            style_class: 'cpu-ram-monitor cpu-ram-horizontal',
            layout_manager: this._rootLayout,
            x_expand: true,
            y_expand: true,
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
        });

        this._cpu = createMetricGroup('CPU', 'cpu-ram-group-cpu');
        this._ram = createMetricGroup('RAM', 'cpu-ram-group-ram');

        this._root.add_child(this._cpu.container);
        this._root.add_child(this._ram.container);
        this.add_child(this._root);

        this._prevCpu = null;
        this._destroyed = false;
        this._isVertical = null;
        this._cancellable = new Gio.Cancellable();
        this._signals = [];
        this._dtpSignalId = 0;

        this._bindOrientationSignals();
        this._syncOrientation();

        this._idleSyncId = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._idleSyncId = 0;
            if (!this._destroyed) {
                this._bindDashToPanelSignal();
                this._syncOrientation();
            }
            return GLib.SOURCE_REMOVE;
        });

        this._update();
        this._timeoutId = GLib.timeout_add_seconds(
            GLib.PRIORITY_DEFAULT,
            POLL_INTERVAL_SECONDS,
            () => {
                this._update();
                return GLib.SOURCE_CONTINUE;
            }
        );
    }

    _bindSignal(obj, signal, callback) {
        if (!obj)
            return;
        const id = obj.connect(signal, callback);
        this._signals.push({obj, id});
    }

    _bindOrientationSignals() {
        this._bindSignal(Main.panel._rightBox, 'notify::orientation', () => this._syncOrientation());
        this._bindSignal(Main.panel, 'style-changed', () => this._syncOrientation());
        this._bindSignal(this, 'style-changed', () => this._syncOrientation());
        this._bindDashToPanelSignal();
    }

    _bindDashToPanelSignal() {
        if (this._dtpSignalId || !global.dashToPanel)
            return;

        this._dtpSignalId = global.dashToPanel.connect('panels-created', () => {
            this._syncOrientation();
        });
    }

    _isVerticalPanel() {
        const dtpPanel = global.dashToPanel?.panels?.find(
            panel => panel.panel === Main.panel
        );
        if (dtpPanel?.geom)
            return Boolean(dtpPanel.geom.vertical);

        if (Main.panel._rightBox?.orientation === Clutter.Orientation.VERTICAL)
            return true;

        return (
            Main.panel.has_style_class_name('vertical') ||
            Main.panel.has_style_class_name('dashtopanelLeft') ||
            Main.panel.has_style_class_name('dashtopanelRight') ||
            this.has_style_class_name('vertical')
        );
    }

    _syncOrientation() {
        if (this._destroyed)
            return;

        const vertical = this._isVerticalPanel();
        if (this._isVertical === vertical)
            return;

        this._isVertical = vertical;
        const orientation = vertical
            ? Clutter.Orientation.VERTICAL
            : Clutter.Orientation.HORIZONTAL;

        this._rootLayout.orientation = orientation;
        this._cpu.layout.orientation = orientation;
        this._ram.layout.orientation = orientation;

        if (vertical) {
            this._root.remove_style_class_name('cpu-ram-horizontal');
            this._root.add_style_class_name('cpu-ram-vertical');
        } else {
            this._root.remove_style_class_name('cpu-ram-vertical');
            this._root.add_style_class_name('cpu-ram-horizontal');
        }

        this.queue_relayout();
        this.container?.queue_relayout();
    }

    async _update() {
        if (this._destroyed)
            return;

        try {
            const [statText, memText] = await Promise.all([
                readFileAsync('/proc/stat', this._cancellable),
                readFileAsync('/proc/meminfo', this._cancellable),
            ]);

            if (this._destroyed)
                return;

            const currentCpu = parseCpuStat(statText);
            const cpuPercent = computeCpuPercent(this._prevCpu, currentCpu);
            if (currentCpu)
                this._prevCpu = currentCpu;

            const ramPercent = parseMemInfo(memText);
            const cpuText = cpuPercent !== null ? `${cpuPercent}%` : '--%';
            const ramText = ramPercent !== null ? `${ramPercent}%` : '--%';

            this._cpu.value.set_text(cpuText);
            this._ram.value.set_text(ramText);
            this.queue_relayout();
        } catch (error) {
            if (!error.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                console.error(`[cpu-ram-monitor] Failed to read system stats: ${error.message}`);
        }
    }

    _onDestroy() {
        this._destroyed = true;

        if (this._idleSyncId) {
            GLib.Source.remove(this._idleSyncId);
            this._idleSyncId = 0;
        }

        if (this._timeoutId) {
            GLib.Source.remove(this._timeoutId);
            this._timeoutId = 0;
        }

        if (this._cancellable) {
            this._cancellable.cancel();
            this._cancellable = null;
        }

        for (const {obj, id} of this._signals)
            obj.disconnect(id);
        this._signals = [];

        if (this._dtpSignalId && global.dashToPanel) {
            global.dashToPanel.disconnect(this._dtpSignalId);
            this._dtpSignalId = 0;
        }

        super._onDestroy();
    }
}

export default class CpuRamMonitorExtension extends Extension {
    enable() {
        this._indicator = new CpuRamIndicator();
        Main.panel.addToStatusArea('cpu-ram-monitor', this._indicator, 0, 'right');
    }

    disable() {
        if (this._indicator) {
            if (this._indicator.menu)
                Main.panel.menuManager.removeMenu(this._indicator.menu);
            this._indicator.destroy();
            this._indicator = null;
        }
    }
}
