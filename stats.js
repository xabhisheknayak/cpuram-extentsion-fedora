import Gio from 'gi://Gio';

const TEXT_DECODER = new TextDecoder('utf-8');

/**
 * Reads a UTF-8 text file asynchronously without blocking the Shell main loop.
 *
 * @param {string} path Absolute file path.
 * @param {Gio.Cancellable | null} cancellable Cancellation handle.
 * @returns {Promise<string>} File contents.
 */
export function readFileAsync(path, cancellable = null) {
    const file = Gio.File.new_for_path(path);
    return new Promise((resolve, reject) => {
        file.load_contents_async(cancellable, (source, result) => {
            try {
                const [, bytes] = source.load_contents_finish(result);
                resolve(TEXT_DECODER.decode(bytes));
            } catch (error) {
                reject(error);
            }
        });
    });
}

/**
 * Parses aggregate CPU jiffies from /proc/stat.
 *
 * @param {string} contents Contents of /proc/stat.
 * @returns {{idle: number, total: number} | null} Parsed counters or null.
 */
export function parseCpuStat(contents) {
    const firstLine = contents.split('\n', 1)[0];
    if (!firstLine || !firstLine.startsWith('cpu '))
        return null;

    const fields = firstLine.trim().split(/\s+/).slice(1).map(Number);
    if (fields.length < 4 || fields.some(Number.isNaN))
        return null;

    const [
        user = 0,
        nice = 0,
        system = 0,
        idle = 0,
        iowait = 0,
        irq = 0,
        softirq = 0,
        steal = 0,
    ] = fields;

    const idleAll = idle + iowait;
    const total = user + nice + system + idleAll + irq + softirq + steal;
    return {idle: idleAll, total};
}

/**
 * Computes CPU usage percentage between two /proc/stat snapshots.
 *
 * @param {{idle: number, total: number} | null} prev Previous snapshot.
 * @param {{idle: number, total: number} | null} curr Current snapshot.
 * @returns {number | null} CPU usage percentage (0-100) or null.
 */
export function computeCpuPercent(prev, curr) {
    if (!prev || !curr)
        return null;

    const deltaTotal = curr.total - prev.total;
    const deltaIdle = curr.idle - prev.idle;
    if (deltaTotal <= 0)
        return null;

    const usedPercent = Math.round(((deltaTotal - deltaIdle) / deltaTotal) * 100);
    return Math.max(0, Math.min(100, usedPercent));
}

/**
 * Parses used memory percentage from /proc/meminfo.
 *
 * @param {string} contents Contents of /proc/meminfo.
 * @returns {number | null} RAM usage percentage (0-100) or null.
 */
export function parseMemInfo(contents) {
    const readKb = key => {
        const match = contents.match(new RegExp(`^${key}:\\s+(\\d+)\\s+kB`, 'm'));
        return match ? Number(match[1]) : null;
    };

    const memTotal = readKb('MemTotal');
    if (!memTotal || memTotal <= 0)
        return null;

    let memAvailable = readKb('MemAvailable');
    if (memAvailable === null) {
        const memFree = readKb('MemFree') ?? 0;
        const buffers = readKb('Buffers') ?? 0;
        const cached = readKb('Cached') ?? 0;
        memAvailable = memFree + buffers + cached;
    }

    const usedPercent = Math.round(((memTotal - memAvailable) / memTotal) * 100);
    return Math.max(0, Math.min(100, usedPercent));
}
