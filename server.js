console.log('--- SERVER RESTARTING: V2 LOADED ---');
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const path = require('path');
const { poolPromise, sql, pool, computeBboxFromCoords, computeBboxFromTacke } = require('./db');
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const multer = require('multer');
const fs = require('fs');
const zlib = require('zlib');
const archiver = require('archiver');
const FormData = require('form-data');
const axios = require('axios');
const webpush = require('web-push');
const crypto = require('crypto');

// Dynamic import for file-type (ESM module)
let FileType;
(async () => {
    FileType = await import('file-type');
})();
const uploadLimiter = rateLimit({
    windowMs: 24 * 60 * 60 * 1000, // 24 hours
    max: 5, // 5 uploads per day
    message: { error: 'Можете учитати максимално 5 записа дневно.' },
    standardHeaders: true,
    legacyHeaders: false,
});

// Auth Rate Limiter (Login, Register, Forgot Password) - Strict
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 10, // 10 attempts per IP
    message: { error: 'Превише покушаја. Сачекајте 15 минута.' },
    standardHeaders: true,
    legacyHeaders: false,
});

// General API Rate Limiter (Search, etc.) - Tightened to prevent scraping
const apiLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 400, // 400 requests per hour per IP
    message: { error: 'Превише захтјева. Сачекајте мало.' },
    standardHeaders: true,
    legacyHeaders: false,
});

// Dedicated short-window Rate Limiter for map search
const searchLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: 60, // 60 searches/viewport refreshes per minute per IP
    message: { error: 'Превише претрага у кратком времену. Сачекајте минут.' },
    standardHeaders: true,
    legacyHeaders: false,
});

// Rate limiter for public share previews (guests without login)
const publicPreviewLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 60, // 60 public preview requests per 15 min per IP
    message: { error: 'Превише захтјева за јавни преглед. Сачекајте мало.' },
    standardHeaders: true,
    legacyHeaders: false,
});

const PUBLIC_PREVIEW_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const PUBLIC_OG_IMAGE_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const PUBLIC_POINT_CACHE_MAX = 500;
const PUBLIC_SET_CACHE_MAX = 200;
const PUBLIC_OG_IMAGE_CACHE_MAX = 40;
const publicPointCache = new Map();
const publicSetCache = new Map();
const publicOgImageCache = new Map();

// Search safety limits & lightweight in-memory caches
const SEARCH_DIRECT_LIMIT = 1500;
const SEARCH_SHOW_ALL_LIMIT = 50000;
const SEARCH_CACHE_TTL_MS = 60 * 1000; // 60 seconds
const SEARCH_CACHE_MAX_ENTRIES = 150;
const THEME_COUNT_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const searchResultsCache = new Map();
const themeCountCache = new Map();

/**
 * Normalize a historical date/time input string for PostgreSQL TIMESTAMP WITH TIME ZONE.
 * Supports:
 *   - AD: "YYYY-MM-DD HH:mm[:ss]" (or 1-4 digit year, optional "н.е." / "AD") -> "YYYY-MM-DD HH:mm:ss"
 *   - BC: "YYYY-MM-DD HH:mm[:ss] п.н.е." / "BC" / "p.n.e." or "-YYYY-MM-DD HH:mm[:ss]" -> "YYYY-MM-DD HH:mm:ss BC"
 *   - Already-valid Date or ISO string -> returned cleanly
 * Returns null if empty/null; throws Error if invalid year 0 or out of PostgreSQL BC range (> 4713 BC).
 */
function normalizeHistoricalTimestamp(rawVal, isEndOfMinute = false) {
    if (rawVal === null || rawVal === undefined) return null;
    if (rawVal instanceof Date) {
        return isNaN(rawVal.getTime()) ? null : rawVal;
    }
    const str = String(rawVal).trim();
    if (!str) return null;

    // Match optional '-', 1-4 digit year, month, day, optional time, optional era suffix
    const m = str.match(
        /^(-)?(\d{1,4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?(?:\s*(п\.?\s*н\.?\s*е\.?|пне|p\.?\s*n\.?\s*e\.?|pne|bc|bce|н\.?\s*е\.?|не|n\.?\s*e\.?|ne|ad|ce))?$/i
    );
    if (!m) {
        // Fallback: if caller passed an ISO string or already-formatted PG timestamp, return as-is
        return str;
    }

    const hasMinus = Boolean(m[1]);
    const yearNum = parseInt(m[2], 10);
    const month = String(parseInt(m[3], 10)).padStart(2, '0');
    const day = String(parseInt(m[4], 10)).padStart(2, '0');
    const hour = m[5] !== undefined ? String(parseInt(m[5], 10)).padStart(2, '0') : (isEndOfMinute ? '23' : '00');
    const minute = m[6] !== undefined ? String(parseInt(m[6], 10)).padStart(2, '0') : (isEndOfMinute ? '59' : '00');
    const second = m[7] !== undefined ? String(parseInt(m[7], 10)).padStart(2, '0') : (isEndOfMinute ? '59' : '00');
    const eraToken = m[8] ? m[8].toLowerCase().replace(/\s+/g, '') : '';
    const isBcToken = /^(п\.?н\.?е\.?|пне|p\.?n\.?e\.?|pne|bc|bce)$/.test(eraToken);
    const isBC = hasMinus || isBcToken;

    if (yearNum < 1 || (isBC && yearNum > 4713) || (!isBC && yearNum > 9999)) {
        throw new Error('Неисправна година датума (дозвољено: 4713 п.н.е. – 9999 н.е., без године 0)');
    }

    const yearPadded = String(yearNum).padStart(4, '0');
    const base = `${yearPadded}-${month}-${day} ${hour}:${minute}:${second}`;
    return isBC ? `${base} BC` : base;
}

/**
 * Compare two normalized PostgreSQL historical timestamp strings ("YYYY-MM-DD HH:mm:ss[ BC]").
 * Returns true if endVal is strictly before startVal.
 */
function isHistoricalEndBeforeStart(startNormalized, endNormalized) {
    if (!startNormalized || !endNormalized) return false;
    const toComparableMs = (val) => {
        if (val instanceof Date) return isNaN(val.getTime()) ? null : val.getTime();
        const s = String(val).trim();
        const m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:\s+(BC))?$/i);
        if (!m) {
            const d = new Date(s);
            return isNaN(d.getTime()) ? null : d.getTime();
        }
        const histYear = parseInt(m[1], 10);
        const isBC = Boolean(m[7]);
        const jsYear = isBC ? (1 - histYear) : histYear;
        const d = new Date(Date.UTC(2000, parseInt(m[2], 10) - 1, parseInt(m[3], 10),
            parseInt(m[4], 10), parseInt(m[5], 10), parseInt(m[6], 10)));
        d.setUTCFullYear(jsYear);
        return isNaN(d.getTime()) ? null : d.getTime();
    };
    const startMs = toComparableMs(startNormalized);
    const endMs = toComparableMs(endNormalized);
    if (startMs === null || endMs === null) return false;
    return endMs < startMs;
}

/**
 * Format a PostgreSQL Date/timestamp into Serbian display string with proper BC ("п.н.е.") handling.
 * For AD dates, preserves the exact Serbian formatting ("D. M. YYYY. HH:mm:ss").
 * For BC dates (jsYear <= 0), converts astronomical year to historical year (1 - jsYear) and appends "п.н.е.".
 */
function formatHistoricalDateSr(dateVal) {
    if (!dateVal) return '';
    const d = dateVal instanceof Date ? dateVal : new Date(dateVal);
    if (isNaN(d.getTime())) return String(dateVal);

    const jsYear = d.getFullYear();
    const pad2 = (n) => String(n).padStart(2, '0');
    const timePart = `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;

    if (jsYear <= 0) {
        const bcYear = 1 - jsYear;
        return `${d.getDate()}. ${d.getMonth() + 1}. ${bcYear}. п.н.е. ${timePart}`;
    }
    return `${d.getDate()}. ${d.getMonth() + 1}. ${jsYear}. ${timePart}`;
}
const themeKoristiBrojCache = new Map();
const activeSearchesByIp = new Map();

function parsePositiveBroj(value) {
    const n = parseInt(value, 10);
    return Number.isFinite(n) && n >= 1 ? n : 1;
}

async function getThemeKoristiBroj(poolInstance, temaId) {
    const key = String(temaId);
    const cached = themeKoristiBrojCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
        return cached.value;
    }
    const res = await poolInstance.request()
        .input('id', sql.Int, parseInt(key, 10))
        .query('SELECT COALESCE(koristi_broj, FALSE) AS koristi_broj FROM teme WHERE id = @id');
    const value = Boolean(res.recordset[0]?.koristi_broj);
    themeKoristiBrojCache.set(key, { value, expiresAt: Date.now() + THEME_COUNT_CACHE_TTL_MS });
    return value;
}

function invalidateThemeSearchCaches(temaId) {
    const key = String(temaId);
    themeCountCache.delete(key);
    themeKoristiBrojCache.delete(key);
    for (const cacheKey of searchResultsCache.keys()) {
        if (cacheKey.includes(`"tabela":"${key}"`)) {
            searchResultsCache.delete(cacheKey);
        }
    }
}

function parseSearchBbox(rawBbox) {
    if (!rawBbox) return null;
    let obj = rawBbox;
    if (typeof rawBbox === 'string') {
        const trimmed = rawBbox.trim();
        if (!trimmed) return null;
        if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
            try {
                obj = JSON.parse(trimmed);
            } catch (e) {
                return null;
            }
        } else {
            const parts = trimmed.split(',').map(Number);
            if (parts.length === 4 && parts.every(Number.isFinite)) {
                obj = { south: parts[0], west: parts[1], north: parts[2], east: parts[3] };
            } else {
                return null;
            }
        }
    }

    let south, west, north, east;
    if (Array.isArray(obj) && obj.length === 4) {
        [west, south, east, north] = obj.map(Number);
    } else if (obj && typeof obj === 'object') {
        south = Number(obj.south);
        west = Number(obj.west);
        north = Number(obj.north);
        east = Number(obj.east);
    } else {
        return null;
    }

    if (![south, west, north, east].every(Number.isFinite)) return null;
    if (south > north) [south, north] = [north, south];

    south = Math.max(-90, Math.min(90, south));
    north = Math.max(-90, Math.min(90, north));

    // If viewport spans >= 360 degrees longitude, cover full longitude range
    if (east - west >= 360) {
        west = -180;
        east = 180;
    } else {
        // Normalize longitudes to [-180, 180]
        const normLng = (lng) => ((((lng + 180) % 360) + 360) % 360) - 180;
        west = normLng(west);
        east = normLng(east);
    }

    return { south, west, north, east };
}

async function getThemeApprovedCount(poolInstance, temaId) {
    const key = String(temaId);
    const cached = themeCountCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
        return cached.count;
    }

    const countResult = await poolInstance.request().query(`SELECT COUNT(*) AS cnt FROM Table_${key} WHERE stanje = '1'`);
    const count = parseInt(countResult.recordset[0]?.cnt, 10) || 0;
    themeCountCache.set(key, { count, expiresAt: Date.now() + THEME_COUNT_CACHE_TTL_MS });
    return count;
}

// Bot Protection Helper (Honeypot + CAPTCHA)
async function validateBotProtection(req) {
    // 1. Honeypot Check (Hidden field should be empty)
    if (req.body._hp_check && req.body._hp_check.length > 0) {
        console.warn(`Bot detected via honeypot from IP ${req.ip}`);
        return { valid: false, error: "Откривен 'бот' (HP)" };
    }

    // 2. reCAPTCHA v3 Check (Only if configured)
    const recaptchaToken = req.body['g-recaptcha-response'];
    const recaptchaSecret = process.env.RECAPTCHA_SECRET_KEY;

    if (recaptchaSecret && recaptchaToken) {
        try {
            const verifyUrl = `https://www.google.com/recaptcha/api/siteverify?secret=${recaptchaSecret}&response=${recaptchaToken}`;
            const response = await axios.post(verifyUrl);
            const data = response.data;

            if (!data.success) {
                // Check if failure is due to domain mismatch or browser error (common in localhost/dev)
                // Google response: { "success": false, "error-codes": ["domain-mismatch"] } or ["browser-error"]
                if (data['error-codes'] && (data['error-codes'].includes('domain-mismatch') || data['error-codes'].includes('browser-error'))) {
                    console.warn(`reCAPTCHA dev/localhost error (${data['error-codes'].join(',')}) - Allowing request from IP ${req.ip}`);
                    return { valid: true };
                }

                // Real bot detection failure (score low)
                if (data.score !== undefined && data.score < 0.5) {
                    console.warn(`Bot detected via reCAPTCHA (score: ${data.score}) from IP ${req.ip}`);
                    return { valid: false, error: "Откривен 'бот' (CAPTCHA)" };
                }

                // Other errors (invalid key, etc) - Fail open or closed?
                // Let's treat undefined score as suspicious only if success is false AND not domain mismatch?
                // Actually, if success is false, score is usually undefined.
                // If success is false and NOT domain mismatch, it might be a bot (invalid token) OR config error.
                // To be safe against bots, we should block if token is invalid.
                // But for now, user is blocked. Let's return error if success is false.
                console.warn(`Bot detected or CAPTCHA error (success: false, codes: ${JSON.stringify(data['error-codes'])}) from IP ${req.ip}`);
                return { valid: false, error: "Откривен 'бот' (CAPTCHA)" };
            }

            // Success true, check score
            if (data.score < 0.5) {
                console.warn(`Bot detected via reCAPTCHA (score: ${data.score}) from IP ${req.ip}`);
                return { valid: false, error: "Откривен 'бот' (CAPTCHA)" };
            }
        } catch (error) {
            console.error('reCAPTCHA verification error:', error.message);
            // Fail open if CAPTCHA service is down? Or fail closed? 
            // Let's log but allow for now to avoid locking users out if config is wrong
        }
    }

    return { valid: true };
}
// VirusTotal API configuration
const VIRUSTOTAL_API_KEY = process.env.VIRUSTOTAL_API_KEY;

// VirusTotal virus scanning function
async function scanFileWithVirusTotal(filePath) {
    if (!VIRUSTOTAL_API_KEY) {
        console.warn('⚠ VirusTotal API key not configured. Files will not be scanned for viruses.');
        return { isInfected: false, viruses: [] };
    }

    try {
        // Step 1: Upload file to VirusTotal
        const form = new FormData();
        form.append('file', fs.createReadStream(filePath));

        const uploadResponse = await axios.post(
            'https://www.virustotal.com/api/v3/files',
            form,
            {
                headers: {
                    ...form.getHeaders(),
                    'x-apikey': VIRUSTOTAL_API_KEY
                },
                maxContentLength: Infinity,
                maxBodyLength: Infinity
            }
        );

        const analysisId = uploadResponse.data.data.id;
        console.log(`VirusTotal: File uploaded for analysis (ID: ${analysisId})`);

        // Step 2: Wait for analysis to complete (poll with timeout)
        const maxAttempts = 12; // 12 attempts * 5 seconds = 60 seconds max
        let attempts = 0;

        while (attempts < maxAttempts) {
            await new Promise(resolve => setTimeout(resolve, 5000)); // Wait 5 seconds
            attempts++;

            try {
                const analysisResponse = await axios.get(
                    `https://www.virustotal.com/api/v3/analyses/${analysisId}`,
                    {
                        headers: { 'x-apikey': VIRUSTOTAL_API_KEY }
                    }
                );

                const status = analysisResponse.data.data.attributes.status;

                if (status === 'completed') {
                    const stats = analysisResponse.data.data.attributes.stats;
                    const isInfected = stats.malicious > 0 || stats.suspicious > 0;

                    if (isInfected) {
                        console.log(`✓ VirusTotal scan complete: INFECTED (${stats.malicious} malicious, ${stats.suspicious} suspicious)`);
                        return {
                            isInfected: true,
                            viruses: [`Detected by ${stats.malicious + stats.suspicious} engines`]
                        };
                    } else {
                        console.log(`✓ VirusTotal scan complete: Clean (${stats.harmless} harmless, ${stats.undetected} undetected)`);
                        return { isInfected: false, viruses: [] };
                    }
                }

                console.log(`VirusTotal: Analysis in progress (attempt ${attempts}/${maxAttempts})...`);
            } catch (pollError) {
                console.error('VirusTotal polling error:', pollError.message);
            }
        }

        // Timeout - assume clean to avoid blocking uploads
        console.warn('⚠ VirusTotal scan timeout - proceeding without scan result');
        return { isInfected: false, viruses: [] };

    } catch (error) {
        console.error('VirusTotal scan error:', error.response?.data || error.message);
        // On error, allow upload to proceed (fail open)
        return { isInfected: false, viruses: [] };
    }
}

// Log VirusTotal status on startup
if (VIRUSTOTAL_API_KEY) {
    console.log('✓ VirusTotal virus scanning enabled');
} else {
    console.warn('⚠ VirusTotal API key not configured. Set VIRUSTOTAL_API_KEY in .env file.');
}
// Configure multer for file uploads
const uploadDir = path.join(__dirname, 'uploads', 'zapisi');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}
function buildSafeFilename(rawOriginalName, uniqueSuffix, fallbackBase = 'file', maxBaseBytes = 100) {
    // Multer/busboy decodes multipart filenames as latin1; recover original UTF-8
    const decoded = Buffer.from(rawOriginalName || '', 'latin1').toString('utf8');
    const rawExt = path.extname(decoded);
    const ext = rawExt.toLowerCase().replace(/[^a-z0-9.]/g, '');
    let base = path.basename(decoded, rawExt)
        .replace(/[<>:"/\\|?*\x00-\x1F]+/g, '_')
        .replace(/\s+/g, ' ')
        .trim();

    // Truncate by UTF-8 byte length so the final filename always stays well under Linux's 255-byte NAME_MAX
    let truncated = '';
    let byteLen = 0;
    for (const ch of base) {
        const chBytes = Buffer.byteLength(ch, 'utf8');
        if (byteLen + chBytes > maxBaseBytes) break;
        truncated += ch;
        byteLen += chBytes;
    }
    truncated = truncated.trim().replace(/\.+$/, '');
    if (!truncated) truncated = fallbackBase;

    return `${truncated}_${uniqueSuffix}${ext}`;
}

const storage = multer.diskStorage({
    destination: function (req, file, cb) { cb(null, uploadDir); },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '_' + Math.round(Math.random() * 1E9);
        cb(null, buildSafeFilename(file.originalname, uniqueSuffix, 'zapis', 100));
    }
});
const upload = multer({
    storage: storage,
    limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
    fileFilter: function (req, file, cb) {
        const allowedTypes = /pdf|jpg|jpeg|png/;
        const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
        const mimetype = allowedTypes.test(file.mimetype);
        if (extname && mimetype) {
            return cb(null, true);
        } else {
            cb(new Error('Дозвољене врсте записа су: PDF, JPG, PNG'));
        }
    }
});
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // Trust Render's proxy for secure cookies (set to 2 if adding your own Cloudflare proxy in front of Render)
const port = process.env.PORT || 3000;

// Apply General API Limiter to data routes to prevent scraping
app.use('/api/search', searchLimiter, apiLimiter);
app.use('/api/zapisi', apiLimiter);
app.use('/api/dogadjaji/search', apiLimiter);
app.use('/api/misljenja/search', apiLimiter);
app.use('/api/points', apiLimiter);
app.use('/api/comments', apiLimiter);

// Domain-restricted CORS (allows karta.srb / punycode, localhost dev, and optional ALLOWED_ORIGINS env var)
const defaultAllowedOrigins = [
    'https://xn--80aa2azak.xn--90a3ac',
    'https://www.xn--80aa2azak.xn--90a3ac',
    'https://карта.срб',
    'https://www.карта.срб',
    `http://localhost:${port}`,
    `http://127.0.0.1:${port}`,
    'http://localhost:3000',
    'http://127.0.0.1:3000'
];
const extraAllowedOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map(o => o.trim())
    .filter(Boolean);
const allowedOrigins = new Set([...defaultAllowedOrigins, ...extraAllowedOrigins]);

app.use(cors({
    origin: (origin, callback) => {
        // Allow same-origin requests without Origin header, server-to-server webhooks, and native mobile apps
        if (!origin || allowedOrigins.has(origin)) {
            return callback(null, true);
        }
        return callback(new Error('Not allowed by CORS'));
    },
    credentials: true
}));
app.use(morgan('dev'));

// Lightweight in-memory server error & slow-request ring buffers (Owner System Analytics)
const SERVER_STARTED_AT = new Date();
const RECENT_ERRORS_MAX = 25;
const RECENT_SLOW_MAX = 15;
const SLOW_REQUEST_THRESHOLD_MS = 1500;
const recentServerErrors = [];
const recentSlowRequests = [];

function recordServerError({ method = 'SYS', path: errPath = '-', status = 500, message = '' }) {
    recentServerErrors.unshift({
        timestamp: new Date().toISOString(),
        method: String(method || 'SYS').slice(0, 12),
        path: String(errPath || '-').slice(0, 180),
        status: Number(status) || 500,
        message: String(message || '').slice(0, 260)
    });
    if (recentServerErrors.length > RECENT_ERRORS_MAX) {
        recentServerErrors.length = RECENT_ERRORS_MAX;
    }
}

app.use((req, res, next) => {
    const startMs = Date.now();
    const origJson = res.json.bind(res);
    res.json = function (body) {
        if (res.statusCode >= 500 && body && typeof body === 'object') {
            res.locals._lastErrorMsg = body.error || body.message || '';
        }
        return origJson(body);
    };
    res.on('finish', () => {
        const durationMs = Date.now() - startMs;
        const reqPath = (req.originalUrl || req.url || '').split('?')[0];
        if (res.statusCode >= 500) {
            recordServerError({
                method: req.method,
                path: reqPath,
                status: res.statusCode,
                message: res.locals._lastErrorMsg || `HTTP ${res.statusCode}`
            });
        }
        if (
            durationMs >= SLOW_REQUEST_THRESHOLD_MS &&
            reqPath.startsWith('/api/') &&
            !reqPath.startsWith('/api/urednik/backup/')
        ) {
            recentSlowRequests.unshift({
                timestamp: new Date().toISOString(),
                method: req.method,
                path: reqPath.slice(0, 180),
                status: res.statusCode,
                durationMs
            });
            if (recentSlowRequests.length > RECENT_SLOW_MAX) {
                recentSlowRequests.length = RECENT_SLOW_MAX;
            }
        }
    });
    next();
});

const jsonParserDefault = express.json({ limit: '1mb' });
const jsonParserMyMaps = express.json({ limit: '6mb' });
app.use((req, res, next) => {
    if (req.path === '/api/user/my-maps') {
        return jsonParserMyMaps(req, res, next);
    }
    return jsonParserDefault(req, res, next);
});
app.use(express.urlencoded({ extended: true }));

// Session configuration
app.use(session({
    store: new PgSession({
        pool: pool,
        tableName: 'session' // Default is "session"
    }),
    secret: process.env.SESSION_SECRET || 'secret_key_change_this',
    resave: false,
    saveUninitialized: false,
    rolling: true, // Refresh session cookie expiry on active usage (keeps logged-in users signed in)
    cookie: {
        secure: process.env.NODE_ENV === 'production', // Set to true if using HTTPS
        maxAge: 24 * 60 * 60 * 1000, // 24 hours (extended to 30 days on Remember Me / Google Sign-In)
        sameSite: 'lax' // Protection against CSRF
    }
}));

// Global Authentication Guard for API routes (guests must log in to access data)
const PUBLIC_API_PATHS = new Set([
    '/api/health',
    '/api/resend-webhook',
    '/api/check-auth',
    '/api/login',
    '/api/auth/google',
    '/api/register',
    '/api/forgot-password',
    '/api/logout'
]);

app.use('/api', (req, res, next) => {
    const fullPath = '/api' + req.path;
    if (
        PUBLIC_API_PATHS.has(fullPath) ||
        fullPath.startsWith('/api/public/') ||
        fullPath === '/api/config/mapbox' ||
        fullPath === '/api/skola/oblasti' ||
        fullPath.startsWith('/api/skola/oblasti/') ||
        fullPath === '/api/skola/top' ||
        fullPath === '/api/skola/rezultati'
    ) {
        return next();
    }
    if (!req.session || !req.session.user) {
        return res.status(401).json({ error: 'Морате бити пријављени' });
    }
    next();
});



// ============================================
// Role & Per-Theme Permission System (Cached)
// ============================================
const USER_PERMS_CACHE_TTL_MS = 120 * 1000; // 2 minutes safety TTL; invalidated immediately on admin update
const userPermissionsCache = new Map();
let permissionSchemaReadyPromise = null;

function isOwnerValue(val) {
    if (val === 1 || val === true) return true;
    if (typeof val === 'string') {
        const v = val.trim().toLowerCase();
        return v === '1' || v === 'vlasnik' || v === 'true';
    }
    return false;
}

function ensurePermissionSchema(pool) {
    if (!permissionSchemaReadyPromise) {
        permissionSchemaReadyPromise = (async () => {
            await pool.request().query(`
                CREATE TABLE IF NOT EXISTS korisnik_tema_prava (
                    korisnik_id INTEGER NOT NULL,
                    tema_id INTEGER NOT NULL,
                    nivo VARCHAR(20) NOT NULL CHECK (nivo IN ('direktan_unos', 'urednik')),
                    PRIMARY KEY (korisnik_id, tema_id)
                )
            `);
            await pool.request().query(`
                CREATE INDEX IF NOT EXISTS idx_ktp_korisnik ON korisnik_tema_prava (korisnik_id)
            `);
            await pool.request().query(`
                ALTER TABLE dogadjaji ADD COLUMN IF NOT EXISTS odobrio INTEGER
            `);
            await pool.request().query(`
                ALTER TABLE dogadjaji ADD COLUMN IF NOT EXISTS odobrio_vrijeme TIMESTAMP WITH TIME ZONE
            `);
            await pool.request().query(`
                ALTER TABLE zapisi ADD COLUMN IF NOT EXISTS odobrio INTEGER
            `);
            await pool.request().query(`
                ALTER TABLE zapisi ADD COLUMN IF NOT EXISTS odobrio_vrijeme TIMESTAMP WITH TIME ZONE
            `);
        })().catch(err => {
            permissionSchemaReadyPromise = null;
            throw err;
        });
    }
    return permissionSchemaReadyPromise;
}

function invalidateUserPermissions(userId) {
    if (userId !== undefined && userId !== null) {
        userPermissionsCache.delete(Number(userId));
    }
}

async function getUserPermissions(userId, existingPool) {
    const uid = Number(userId);
    if (!Number.isInteger(uid) || uid <= 0) {
        return null;
    }

    const now = Date.now();
    const cached = userPermissionsCache.get(uid);
    if (cached && cached.expiresAt > now) {
        return cached.perms;
    }

    const pool = existingPool || await poolPromise;
    await ensurePermissionSchema(pool);

    const [userRes, pravaRes] = await Promise.all([
        pool.request()
            .input('id', sql.Int, uid)
            .query('SELECT urednik, moze_ucitati, blokiran, zabranjen FROM korisnik WHERE id = @id'),
        pool.request()
            .input('id', sql.Int, uid)
            .query('SELECT tema_id, nivo FROM korisnik_tema_prava WHERE korisnik_id = @id')
    ]);

    if (userRes.recordset.length === 0) {
        return null;
    }

    const row = userRes.recordset[0];
    const isBlocked = row.blokiran === 1 || row.blokiran === true || row.zabranjen === 1 || row.zabranjen === true;
    const isOwner = !isBlocked && isOwnerValue(row.urednik);
    const globalAutoApprove = !isBlocked && (row.moze_ucitati === 1 || row.moze_ucitati === true);

    const editorTemaSet = new Set();
    const autoApproveTemaSet = new Set();

    if (!isBlocked) {
        for (const p of (pravaRes.recordset || [])) {
            const tid = Number(p.tema_id);
            if (!Number.isInteger(tid)) continue;
            if (p.nivo === 'urednik') {
                editorTemaSet.add(tid);
                autoApproveTemaSet.add(tid);
            } else if (p.nivo === 'direktan_unos') {
                autoApproveTemaSet.add(tid);
            }
        }
    }

    const editorTemaIds = Array.from(editorTemaSet);
    const autoApproveTemaIds = Array.from(autoApproveTemaSet);

    const perms = {
        userId: uid,
        isBlocked,
        isOwner,
        globalAutoApprove,
        editorTemaIds,
        autoApproveTemaIds,
        canAccessUrednikTab: !isBlocked && (isOwner || editorTemaIds.length > 0),
        canModerateTema: (temaId) => !isBlocked && (isOwner || editorTemaSet.has(Number(temaId))),
        canAutoApproveTema: (temaId) => !isBlocked && (isOwner || globalAutoApprove || autoApproveTemaSet.has(Number(temaId))),
        canAutoApproveDogadjaj: !isBlocked && (isOwner || globalAutoApprove || autoApproveTemaSet.size > 0),
        canAutoApproveZapis: !isBlocked && (isOwner || globalAutoApprove)
    };

    userPermissionsCache.set(uid, { perms, expiresAt: now + USER_PERMS_CACHE_TTL_MS });
    return perms;
}

async function requireOwner(req, res) {
    if (!req.session || !req.session.user) {
        res.status(401).json({ error: 'Морате бити пријављени' });
        return null;
    }
    const perms = await getUserPermissions(req.session.user.id);
    if (!perms || perms.isBlocked) {
        res.status(403).json({ error: 'Ваш налог је блокиран' });
        return null;
    }
    if (!perms.isOwner) {
        res.status(403).json({ error: 'Немате дозволу' });
        return null;
    }
    return perms;
}

async function requireUrednikAccess(req, res) {
    if (!req.session || !req.session.user) {
        res.status(401).json({ error: 'Морате бити пријављени' });
        return null;
    }
    const perms = await getUserPermissions(req.session.user.id);
    if (!perms || perms.isBlocked) {
        res.status(403).json({ error: 'Ваш налог је блокиран' });
        return null;
    }
    if (!perms.canAccessUrednikTab) {
        res.status(403).json({ error: 'Немате дозволу' });
        return null;
    }
    return perms;
}

// API Routes

// Email helper function using Resend API (+ persistent daily/monthly quota tracking)
const RESEND_DAILY_LIMIT = parseInt(process.env.RESEND_DAILY_LIMIT, 10) || 100;
const RESEND_MONTHLY_LIMIT = parseInt(process.env.RESEND_MONTHLY_LIMIT, 10) || 3000;
let lastResendHeaderQuota = null;

async function recordEmailQuotaUsage(recipientCount, isNalaz = false) {
    try {
        const count = Math.max(1, parseInt(recipientCount, 10) || 1);
        const nalaziInc = isNalaz ? count : 0;
        const pool = await poolPromise;
        await pool.request()
            .input('ukupno', sql.Int, count)
            .input('nalazi', sql.Int, nalaziInc)
            .query(`
                INSERT INTO email_dnevni_brojac (datum, ukupno, nalazi, azurirano)
                VALUES (CURRENT_DATE, @ukupno, @nalazi, NOW())
                ON CONFLICT (datum) DO UPDATE
                SET ukupno = email_dnevni_brojac.ukupno + EXCLUDED.ukupno,
                    nalazi = email_dnevni_brojac.nalazi + EXCLUDED.nalazi,
                    azurirano = NOW()
            `);
    } catch (err) {
        console.warn('Could not record email quota usage:', err.message);
    }
}

async function sendEmail({ to, subject, html, text, bcc, category }) {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
        console.error('RESEND_API_KEY is missing in .env file');
        throw new Error('API кључ није подешен.');
    }

    try {
        const toList = Array.isArray(to) ? to.filter(Boolean) : (to ? [to] : []);
        const bccList = Array.isArray(bcc) ? bcc.filter(Boolean) : (bcc ? [bcc] : []);
        const senderName = (category === 'nalaz' || category === 'posta') ? 'КАРТА.СРБ' : 'Kontakt obrazac';
        const payload = {
            from: `${senderName} <kontakt@xn--80aa2azak.xn--90a3ac>`,
            to: toList,
            subject: subject,
            html: html
        };
        if (category === 'nalaz' || category === 'posta') {
            const replyToAddr = (process.env.RESEND_REPLY_TO || 'kontakt@tokkro.resend.app').trim();
            if (replyToAddr) {
                payload.reply_to = replyToAddr;
            }
        }
        if (text) {
            payload.text = text;
        }
        if (bccList.length > 0) {
            payload.bcc = bccList;
        }

        const response = await axios.post('https://api.resend.com/emails', payload, {
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json'
            }
        });

        // Capture Resend quota headers if exposed by API
        try {
            const h = response.headers || {};
            if (h['x-resend-daily-quota'] || h['ratelimit-remaining']) {
                lastResendHeaderQuota = {
                    dailyQuotaUsed: h['x-resend-daily-quota'] ? Number(h['x-resend-daily-quota']) : null,
                    rateRemaining: h['ratelimit-remaining'] ? Number(h['ratelimit-remaining']) : null,
                    updatedAt: new Date().toISOString()
                };
            }
        } catch (e) {}

        // Persist count in PostgreSQL (background, never blocks email result)
        recordEmailQuotaUsage(toList.length + bccList.length, category === 'nalaz');

        return response.data;
    } catch (error) {
        const errorData = error.response ? error.response.data : error.message;
        console.error('Resend API error details:', JSON.stringify(errorData, null, 2));
        recordServerError({
            method: 'RESEND',
            path: 'https://api.resend.com/emails',
            status: error.response ? error.response.status : 500,
            message: typeof errorData === 'string' ? errorData : JSON.stringify(errorData)
        });
        throw error;
    }
}

// Health Check Endpoint
app.get('/api/health', async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.query('SELECT 1 as connected');
        res.json({
            status: 'ok',
            database: 'connected',
            node_env: process.env.NODE_ENV,
            timestamp: new Date().toISOString()
        });
    } catch (err) {
        res.status(500).json({
            status: 'error',
            database: 'disconnected',
            error: err.message,
            timestamp: new Date().toISOString()
        });
    }
});

function napraviKontaktIsecak(message) {
    const ocisceno = String(message || '').replace(/\s+/g, ' ').trim();
    const prvihDeset = Array.from(ocisceno).slice(0, 10).join('');
    return prvihDeset + '...';
}

// GET /api/kontakt/poruke (Public list of latest sent contact messages - minimal metadata only)
app.get('/api/kontakt/poruke', async (req, res) => {
    const parsedLimit = parseInt(req.query.limit, 10);
    const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 20) : 10;

    try {
        await poolPromise;
        const [listResult, countResult] = await Promise.all([
            pool.query(
                `SELECT id, naslov, isecak, poslato_u
                 FROM kontakt_poruke
                 ORDER BY poslato_u DESC, id DESC
                 LIMIT $1`,
                [limit]
            ),
            pool.query('SELECT COUNT(*)::int AS ukupno FROM kontakt_poruke')
        ]);

        res.json({
            poruke: listResult.rows,
            ukupno: countResult.rows[0] ? countResult.rows[0].ukupno : 0
        });
    } catch (error) {
        console.error('Error fetching kontakt_poruke:', error.message);
        res.status(500).json({ error: 'Грешка при учитавању листе порука.' });
    }
});

// POST /api/kontakt (Contact form submission via Resend)
app.post('/api/kontakt', async (req, res) => {
    const { subject, message } = req.body;
    const cleanSubject = String(subject || '').trim();
    const cleanMessage = String(message || '').trim();

    if (!cleanSubject || !cleanMessage) {
        return res.status(400).json({ error: 'Наслов и порука су обавезни.' });
    }

    const ownerEmail = process.env.OWNER_GMAIL || 'bozur.vujicic@gmail.com';
    const userEmail = req.session.user ? (req.session.user.email || req.session.user.eposta || 'anonymous@karta.rs') : 'anonymous@karta.rs';
    const userName = req.session.user ? (req.session.user.username || req.session.user.korisnik || req.session.user.ime || 'Anonymous User') : 'Anonymous User';

    try {
        const data = await sendEmail({
            to: ownerEmail,
            subject: `Kontakt obrazac: ${cleanSubject}`,
            html: `
                <p><strong>Od:</strong> ${userName} (${userEmail})</p>
                <p><strong>Naslov:</strong> ${cleanSubject}</p>
                <p><strong>Poruka:</strong></p>
                <p>${cleanMessage.replace(/\n/g, '<br>')}</p>
            `
        });

        let poruka = null;
        try {
            const dbWrap = await poolPromise;
            const isecak = napraviKontaktIsecak(cleanMessage);
            const insertResult = await pool.query(
                `INSERT INTO kontakt_poruke (naslov, isecak)
                 VALUES ($1, $2)
                 RETURNING id, naslov, isecak, poslato_u`,
                [cleanSubject.slice(0, 150), isecak]
            );
            poruka = insertResult.rows[0] || null;

            // Save into owner's mini-inbox so replies go out as kontakt@карта.срб without exposing personal Gmail
            await ensurePostaSchema();
            await dbWrap.request()
                .input('smer', sql.NVarChar, 'in')
                .input('izvor', sql.NVarChar, 'kontakt')
                .input('od_adresa', sql.NVarChar, String(userEmail || '').slice(0, 200))
                .input('od_ime', sql.NVarChar, String(userName || '').slice(0, 200))
                .input('ka_adresa', sql.NVarChar, 'kontakt@карта.срб')
                .input('naslov', sql.NVarChar, cleanSubject.slice(0, 300))
                .input('tekst', sql.NVarChar, cleanMessage.slice(0, 15000))
                .query(`
                    INSERT INTO posta_poruke (smer, izvor, od_adresa, od_ime, ka_adresa, naslov, tekst, prilozi_json)
                    VALUES (@smer, @izvor, @od_adresa, @od_ime, @ka_adresa, @naslov, @tekst, '[]')
                `);
        } catch (dbError) {
            console.error('Error saving kontakt_poruke / posta_poruke entry:', dbError.message);
        }

        res.json({ success: true, data, poruka });
    } catch (error) {
        res.status(500).json({ error: 'Грешка при слању е-поште.' });
    }
});

// POST /api/resend-webhook (Handling inbound emails from Resend)
app.post('/api/resend-webhook', async (req, res) => {
    console.log('--- Resend Webhook Received ---');
    console.log('Headers:', JSON.stringify(req.headers, null, 2));
    console.log('Payload:', JSON.stringify(req.body, null, 2));

    const payload = req.body;

    if (payload.type !== 'email.received') {
        console.log(`Webhook received: ${payload.type}`);
        return res.sendStatus(200);
    }

    const emailData = payload.data || {};
    const ownerEmail = process.env.OWNER_GMAIL || 'bozur.vujicic@gmail.com';
    const resendEmailId = emailData.email_id || emailData.id || '';

    console.log(`Inbound email received from ${emailData.from} to ${emailData.to} (email_id=${resendEmailId})`);

    try {
        // Newer Resend webhooks send metadata only — fetch full body/attachments via Receiving API if needed
        let bodyText = emailData.text || '';
        let bodyHtml = emailData.html || '';
        let attachmentsMeta = Array.isArray(emailData.attachments) ? emailData.attachments : [];

        if (resendEmailId && process.env.RESEND_API_KEY && (!bodyText && !bodyHtml)) {
            try {
                const detailResp = await axios.get(`https://api.resend.com/emails/receiving/${encodeURIComponent(resendEmailId)}`, {
                    headers: { 'Authorization': `Bearer ${process.env.RESEND_API_KEY}` },
                    timeout: 6000
                });
                const detail = detailResp.data || {};
                bodyText = detail.text || bodyText;
                bodyHtml = detail.html || bodyHtml;
                if (Array.isArray(detail.attachments) && detail.attachments.length > 0) {
                    attachmentsMeta = detail.attachments;
                }
            } catch (fetchErr) {
                console.warn('Could not fetch full inbound email from Resend API:', fetchErr.message);
            }
        }

        // Fallback: if webhook has no plain text, strip HTML tags cleanly for inbox storage
        const storedText = (bodyText || String(bodyHtml || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n\n').replace(/<[^>]+>/g, '').trim() || 'Нема текстуалног садржаја.').slice(0, 15000);
        const rawFrom = String(emailData.from || '').trim();
        const emailMatch = rawFrom.match(/<([^>]+)>/);
        const senderAddr = (emailMatch ? emailMatch[1] : rawFrom).trim().slice(0, 200);
        const senderName = (emailMatch ? rawFrom.replace(/<[^>]+>/, '').replace(/"/g, '') : '').trim().slice(0, 200);
        const toAddr = Array.isArray(emailData.to) ? emailData.to.join(', ') : String(emailData.to || '');
        const cleanAtts = attachmentsMeta.map(a => ({
            id: String(a.id || ''),
            filename: String(a.filename || 'prilog').slice(0, 200),
            content_type: String(a.content_type || 'application/octet-stream').slice(0, 120),
            size: Number(a.size) || 0
        })).filter(a => a.id);

        try {
            await ensurePostaSchema();
            const dbWrap = await poolPromise;
            await dbWrap.request()
                .input('smer', sql.NVarChar, 'in')
                .input('izvor', sql.NVarChar, 'email')
                .input('resend_email_id', sql.NVarChar, resendEmailId ? String(resendEmailId).slice(0, 120) : null)
                .input('od_adresa', sql.NVarChar, senderAddr || 'непознато')
                .input('od_ime', sql.NVarChar, senderName)
                .input('ka_adresa', sql.NVarChar, toAddr.slice(0, 200))
                .input('naslov', sql.NVarChar, String(emailData.subject || '(без наслова)').slice(0, 300))
                .input('tekst', sql.NVarChar, storedText)
                .input('prilozi_json', sql.NVarChar, JSON.stringify(cleanAtts))
                .query(`
                    INSERT INTO posta_poruke (smer, izvor, resend_email_id, od_adresa, od_ime, ka_adresa, naslov, tekst, prilozi_json)
                    VALUES (@smer, @izvor, @resend_email_id, @od_adresa, @od_ime, @ka_adresa, @naslov, @tekst, @prilozi_json)
                `);
        } catch (dbErr) {
            console.error('Error saving inbound email into posta_poruke:', dbErr.message);
        }

        // Notify owner on Gmail (short notice reminding them to reply inside Urednik -> пошта so personal email stays hidden)
        const attNote = cleanAtts.length > 0 ? `<p><strong>Прилози:</strong> ${cleanAtts.length} (${cleanAtts.map(a => escapeHtmlAttr(a.filename)).join(', ')})</p>` : '';
        await sendEmail({
            to: ownerEmail,
            subject: `[КАРТА.СРБ пошта] ${emailData.subject || '(без наслова)'}`,
            category: 'posta',
            html: `
                <div style="font-family: Arial, sans-serif; font-size: 14px; color: #222; max-width: 560px;">
                    <p style="margin: 0 0 8px 0;">Стигла је нова порука на <strong>${escapeHtmlAttr(toAddr || 'kontakt@карта.срб')}</strong>.</p>
                    <p style="margin: 0 0 4px 0;"><strong>Од:</strong> ${escapeHtmlAttr(rawFrom)}</p>
                    <p style="margin: 0 0 4px 0;"><strong>Наслов:</strong> ${escapeHtmlAttr(emailData.subject || '(без наслова)')}</p>
                    ${attNote}
                    <div style="margin: 12px 0; padding: 10px; background: #f6f7f9; border-left: 3px solid #f5a615; white-space: pre-wrap;">${escapeHtmlAttr(storedText.slice(0, 600))}${storedText.length > 600 ? '…' : ''}</div>
                    <p style="font-size: 12px; color: #666; margin: 10px 0 0 0;">
                        Одговорите директно у <strong>Уредник &rarr; пошта</strong> на КАРТА.СРБ како би одговор отишао са <em>kontakt@карта.срб</em> (без откривања ваше приватне адресе).
                    </p>
                </div>
            `
        });

        res.sendStatus(200);
    } catch (error) {
        console.error('Error forwarding inbound email:', error.message);
        res.status(500).send('Error forwarding email');
    }
});

// GET /api/comments (Modified to support filtering by target)
app.get('/api/comments', async (req, res) => {
    const { table, id } = req.query; // table = target_type, id = target_id

    try {
        const pool = await poolPromise;
        await ensureKorisnikPodrskaColumn(pool);
        const userId = req.session.user ? req.session.user.id : 0;

        let query = `
            SELECT 
                c.*, 
                CASE WHEN cu.user_id IS NOT NULL THEN 1 ELSE 0 END AS user_has_upvoted,
                CASE WHEN cd.user_id IS NOT NULL THEN 1 ELSE 0 END AS user_has_downvoted,
                k.slika_url AS author_picture_url,
                k.korisnik,
                k.eposta,
                k.ime,
                k.prezime,
                k.nivo_podrske,
                k.urednik,
                COALESCE(k.brojac_stavki, 0) AS author_stavki,
                COALESCE(k.brojac_dogadjaja, 0) AS author_dogadjaja,
                COALESCE(k.brojac_zapisa, 0) AS author_zapisa
            FROM comments c
            LEFT JOIN korisnik k ON c.creator = k.id
            LEFT JOIN comment_upvotes cu ON c.id = cu.comment_id AND cu.user_id = @userId
            LEFT JOIN comment_downvotes cd ON c.id = cd.comment_id AND cd.user_id = @userId
        `;

        if (table && id) {
            query += ` WHERE c.target_type = @target_type AND c.target_id = @target_id`;
        }

        query += ` ORDER BY c.created ASC`;

        const request = pool.request()
            .input('userId', sql.Int, userId);

        if (table && id) {
            request.input('target_type', sql.NVarChar, table)
                .input('target_id', sql.Int, id);
        }

        const result = await request.query(query);

        // Process results to handle dynamic fullname/username, latest avatar, and tier ring
        const processedResults = result.recordset.map(row => {
            let displayName = row.fullname; // Default to stored fullname

            // Fallback logic for username/email
            if (row.korisnik) {
                displayName = row.korisnik;
            } else if (row.ime) {
                displayName = row.ime + (row.prezime ? ' ' + row.prezime : '');
            } else if (row.eposta) {
                displayName = row.eposta.split('@')[0];
            }

            const basePoints = (parseInt(row.author_stavki, 10) || 0) * 10
                + (parseInt(row.author_dogadjaja, 10) || 0) * 5
                + (parseInt(row.author_zapisa, 10) || 0) * 5;
            let avatarRing = null;
            if (isOwnerValue(row.urednik) || basePoints >= AVATAR_TIER3_POINTS || row.nivo_podrske === 'zaduzbinar') {
                avatarRing = 'gold';
            } else if (basePoints >= AVATAR_TIER2_POINTS || row.nivo_podrske === 'dobrotvor') {
                avatarRing = 'silver';
            }

            return {
                ...row,
                fullname: displayName,
                profile_picture_url: row.author_picture_url || row.profile_picture_url,
                avatar_ring: avatarRing
            };
        });

        res.set('Cache-Control', 'no-store');
        res.json(processedResults);
    } catch (err) {
        console.error(err);
        res.status(500).send(err.message);
    }
});

// POST /api/misljenja/search (Browse and filter latest comments across themes and events)
app.post('/api/misljenja/search', async (req, res) => {
    try {
        const { tema, tekst, korisnik, sort, limit, na_moje } = req.body || {};
        const pool = await poolPromise;
        const request = pool.request();

        let query = `
            SELECT
                c.id,
                c.parent,
                c.target_type,
                c.target_id,
                c.created,
                c.content,
                COALESCE(c.upvote_count, 0) AS upvote_count,
                COALESCE(c.downvote_count, 0) AS downvote_count,
                c.fullname,
                k.korisnik,
                k.ime,
                k.prezime,
                k.eposta,
                CASE
                    WHEN c.target_type = 'dogadjaji' THEN 'Догађаји'
                    ELSE COALESCE(t.naziv, c.target_type)
                END AS tema_naziv,
                (SELECT COUNT(*) FROM comments r WHERE r.parent = c.id) AS reply_count
            FROM comments c
            LEFT JOIN comments p ON c.parent = p.id
            LEFT JOIN korisnik k ON c.creator = k.id
            LEFT JOIN teme t ON CAST(t.id AS VARCHAR) = REPLACE(c.target_type, 'Table_', '')
        `;

        const conditions = [];

        if (na_moje) {
            if (!req.session || !req.session.user || !req.session.user.id) {
                return res.status(401).json({
                    success: false,
                    error: 'Морате бити пријављени да бисте видјели мишљења на ваше уносе.'
                });
            }
            conditions.push("((c.parent IS NULL AND c.target_owner_id = @currentUserId) OR (c.parent IS NOT NULL AND p.creator = @currentUserId)) AND c.creator <> @currentUserId");
            request.input('currentUserId', sql.Int, req.session.user.id);
        }

        if (tema) {
            const temaStr = String(tema).trim();
            if (temaStr === 'dogadjaji') {
                conditions.push("c.target_type = 'dogadjaji'");
            } else if (/^\d+$/.test(temaStr)) {
                conditions.push("(c.target_type = @tema OR c.target_type = @temaTable)");
                request.input('tema', sql.NVarChar, temaStr);
                request.input('temaTable', sql.NVarChar, 'Table_' + temaStr);
            }
        }

        if (tekst && String(tekst).trim()) {
            conditions.push("c.content LIKE @tekst");
            request.input('tekst', sql.NVarChar, `%${String(tekst).trim()}%`);
        }

        if (korisnik && String(korisnik).trim()) {
            conditions.push("(COALESCE(k.korisnik, '') LIKE @korisnik OR COALESCE(c.fullname, '') LIKE @korisnik)");
            request.input('korisnik', sql.NVarChar, `%${String(korisnik).trim()}%`);
        }

        if (conditions.length > 0) {
            query += ' WHERE ' + conditions.join(' AND ');
        }

        switch (sort) {
            case 'oldest':
                query += ' ORDER BY c.created ASC, c.id ASC';
                break;
            case 'upvotes':
                query += ' ORDER BY COALESCE(c.upvote_count, 0) DESC, c.created DESC';
                break;
            case 'downvotes':
                query += ' ORDER BY COALESCE(c.downvote_count, 0) DESC, c.created DESC';
                break;
            case 'active':
                query += ' ORDER BY (COALESCE(c.upvote_count, 0) + COALESCE(c.downvote_count, 0)) DESC, c.created DESC';
                break;
            case 'newest':
            default:
                query += ' ORDER BY c.created DESC, c.id DESC';
                break;
        }

        const parsedLimit = parseInt(limit, 10);
        const safeLimit = (!isNaN(parsedLimit) && parsedLimit > 0 && parsedLimit <= 200) ? parsedLimit : 100;
        query += ' LIMIT @limit';
        request.input('limit', sql.Int, safeLimit);

        const result = await request.query(query);

        const results = result.recordset.map(row => {
            let displayName = row.fullname;
            if (row.korisnik) {
                displayName = row.korisnik;
            } else if (row.ime) {
                displayName = row.ime + (row.prezime ? ' ' + row.prezime : '');
            } else if (row.eposta) {
                displayName = row.eposta.split('@')[0];
            }

            return {
                id: row.id,
                parent: row.parent,
                target_type: row.target_type,
                target_id: row.target_id,
                tema_naziv: row.tema_naziv,
                created: row.created,
                content: row.content || '',
                upvote_count: parseInt(row.upvote_count, 10) || 0,
                downvote_count: parseInt(row.downvote_count, 10) || 0,
                reply_count: parseInt(row.reply_count, 10) || 0,
                author: displayName || 'Непознат'
            };
        });

        res.json({
            success: true,
            results
        });
    } catch (err) {
        console.error('Error searching misljenja:', err);
        res.status(500).json({ error: 'Грешка при учитавању мишљења' });
    }
});


// GET /api/points/:id (Replaces back/test4.asp)
app.get('/api/points/:id', async (req, res) => {
    const { id } = req.params;
    const { table } = req.query;

    // Basic validation for table name to prevent SQL injection
    if (!/^\d+$/.test(table)) {
        return res.status(400).json({ error: "Invalid table parameter" });
    }

    const tableName = `Table_${table}`;

    try {
        const pool = await poolPromise;
        const [result, koristiBroj] = await Promise.all([
            pool.request()
                .input('uid', sql.Int, id)
                .query(`select vrsta, podvrsta, razred, vrijeme0, vrijeme1, opis, izvor, tp, tv, dodao_vrijeme, izmjenio_vrijeme, zapis, COALESCE(broj, 1) AS broj from ${tableName} WHERE id = @uid`),
            getThemeKoristiBroj(pool, table)
        ]);

        if (result.recordset.length === 0) {
            return res.status(404).json({ error: "Point not found" });
        }

        const row = result.recordset[0];

        // Fetch zapis naziv if exists
        let zapisNaziv = null;
        if (row.zapis) {
            const zapisResult = await pool.request()
                .input('zid', sql.Int, row.zapis)
                .query('SELECT naziv FROM zapisi WHERE id = @zid');
            if (zapisResult.recordset.length > 0) {
                zapisNaziv = zapisResult.recordset[0].naziv;
            }
        }

        res.json({
            vrs: row.vrsta,
            pod: row.podvrsta,
            raz: row.razred,
            vri0: row.vrijeme0,
            vri1: row.vrijeme1,
            opi: row.opis,
            izv: row.izvor,
            prostorno: row.tp,
            vremenski: row.tv,
            dodao_vrijeme: row.dodao_vrijeme,
            izmjenio_vrijeme: row.izmjenio_vrijeme,
            zapis: row.zapis,
            zapis_naziv: zapisNaziv,
            broj: parsePositiveBroj(row.broj),
            koristi_broj: koristiBroj
        });
    } catch (err) {
        res.status(500).send(err.message);
    }
});

// POST /api/search (Universal bbox + server-side clustering for all table_X)
app.post('/api/search', async (req, res) => {
    const { tabela, vrsta, podvrsta, razred, prostorno, vremenski, izvor, opis, od, do: doDate } = req.body;

    // Basic validation for table name
    if (!/^\d+$/.test(String(tabela || ''))) {
        return res.status(400).json({ error: "Invalid table parameter" });
    }

    const tableName = `Table_${tabela}`;
    const hasRazred = razred !== undefined && razred !== null && String(razred).trim() !== '';
    const hasVrsta = vrsta !== undefined && vrsta !== null && String(vrsta).trim() !== '';
    const hasPodvrsta = podvrsta !== undefined && podvrsta !== null && String(podvrsta).trim() !== '';
    const isIdLookup = req.body.id !== undefined && req.body.id !== null && String(req.body.id).trim() !== '';

    const bbox = isIdLookup ? null : parseSearchBbox(req.body.bbox);
    const rawZoom = Number(req.body.zoom);
    const parsedZoom = Number.isFinite(rawZoom) ? Math.max(1, Math.min(20, Math.round(rawZoom))) : null;

    // Role check for showAll ("прикажи све"): only owner or editor for this theme
    const requestedShowAll = req.body.showAll === true || req.body.showAll === 'true' || req.body.showAll === '1' || req.body.showAll === 1;
    let allowShowAll = false;
    if (requestedShowAll && !isIdLookup && req.session && req.session.user && req.session.user.id) {
        try {
            const poolForPerms = await poolPromise;
            const perms = await getUserPermissions(req.session.user.id, poolForPerms);
            if (perms && !perms.isBlocked && perms.canModerateTema(tabela)) {
                allowShowAll = true;
            }
        } catch (permErr) {
            console.warn('Could not verify showAll permissions:', permErr.message);
        }
    }

    const roundCoord = (v) => Math.round(v * 1000) / 1000;
    const cacheKey = JSON.stringify({
        tabela: String(tabela),
        id: isIdLookup ? String(req.body.id) : '',
        vrsta: hasVrsta ? String(vrsta).trim() : '',
        podvrsta: hasPodvrsta ? String(podvrsta).trim() : '',
        razred: hasRazred ? String(razred).trim() : '',
        prostorno: prostorno || '',
        vremenski: vremenski || '',
        izvor: izvor || '',
        opis: opis || '',
        od: od || '',
        doDate: doDate || '',
        bbox: (!allowShowAll && bbox) ? [roundCoord(bbox.south), roundCoord(bbox.west), roundCoord(bbox.north), roundCoord(bbox.east)] : null,
        zoom: (!allowShowAll && parsedZoom !== null) ? parsedZoom : null,
        showAll: allowShowAll
    });

    // Serve identical recent search from short-TTL in-memory cache
    const cachedEntry = searchResultsCache.get(cacheKey);
    if (cachedEntry && cachedEntry.expiresAt > Date.now()) {
        return res.json(cachedEntry.payload);
    }

    const clientIp = req.ip || req.connection?.remoteAddress || 'unknown';
    const currentInFlight = activeSearchesByIp.get(clientIp) || 0;
    if (currentInFlight >= 3) {
        return res.status(429).json({ error: 'Претходна претрага је још у току. Сачекајте тренутак.' });
    }

    activeSearchesByIp.set(clientIp, currentInFlight + 1);
    try {
        const pool = await poolPromise;
        const koristiBroj = await getThemeKoristiBroj(pool, tabela);

        // Build base filter conditions & parameter binder
        const baseConditions = [];
        const baseParams = [];

        if (isIdLookup) {
            baseConditions.push("id = @id");
            baseParams.push(['id', sql.Int, parseInt(req.body.id, 10)]);
        }
        if (hasVrsta) {
            baseConditions.push("TRIM(vrsta) = @vrsta");
            baseParams.push(['vrsta', sql.NVarChar, String(vrsta).trim()]);
        }
        if (hasPodvrsta) {
            baseConditions.push("TRIM(podvrsta) = @podvrsta");
            baseParams.push(['podvrsta', sql.NVarChar, String(podvrsta).trim()]);
        }
        if (hasRazred) {
            baseConditions.push("TRIM(razred) = @razred");
            baseParams.push(['razred', sql.NVarChar, String(razred).trim()]);
        }
        if (prostorno) {
            baseConditions.push("tp LIKE @prostorno");
            baseParams.push(['prostorno', sql.NVarChar, `%${prostorno}%`]);
        }
        if (vremenski) {
            baseConditions.push("tv LIKE @vremenski");
            baseParams.push(['vremenski', sql.NVarChar, `%${vremenski}%`]);
        }
        if (izvor && izvor !== '-1') {
            if (izvor === '1') {
                baseConditions.push("(zapis IS NOT NULL OR LEN(ISNULL(izvor,'')) > 20)");
            } else {
                baseConditions.push("(zapis IS NULL AND LEN(ISNULL(izvor,'')) <= 20)");
            }
        }
        if (opis) {
            baseConditions.push("opis LIKE @opis");
            baseParams.push(['opis', sql.NVarChar, `%${opis}%`]);
        }

        // Filter to only show approved objects
        baseConditions.push("stanje = '1'");

        const isBorderTheme = String(tabela) === '6';

        if (isBorderTheme) {
            // Interval overlap for historical borders: include polities active during any part of [od, do]
            if (od) {
                baseConditions.push("(vrijeme1 IS NULL OR vrijeme1 >= @od)");
                const odVal = normalizeHistoricalTimestamp(od, false);
                baseParams.push(['od', sql.DateTime2, odVal]);
            }
            if (doDate) {
                baseConditions.push("(vrijeme0 IS NULL OR vrijeme0 <= @do)");
                const doVal = normalizeHistoricalTimestamp(doDate, true);
                baseParams.push(['do', sql.DateTime2, doVal]);
            }
        } else {
            if (od) {
                baseConditions.push("vrijeme0 >= @od");
                const odVal = normalizeHistoricalTimestamp(od, false);
                baseParams.push(['od', sql.DateTime2, odVal]);
            }
            if (doDate) {
                baseConditions.push("COALESCE(vrijeme1, vrijeme0) <= @do");
                const doVal = normalizeHistoricalTimestamp(doDate, true);
                baseParams.push(['do', sql.DateTime2, doVal]);
            }
        }

        const bindBaseParams = (reqObj) => {
            for (const [name, type, val] of baseParams) {
                reqObj.input(name, type, val);
            }
            return reqObj;
        };

        const bindBboxParams = (reqObj, box) => {
            reqObj.input('south', sql.Float, box.south);
            reqObj.input('north', sql.Float, box.north);
            reqObj.input('west', sql.Float, box.west);
            reqObj.input('east', sql.Float, box.east);
            return reqObj;
        };

        const buildBboxCondition = (box) => {
            if (box.west <= box.east) {
                return "(min_lat IS NOT NULL AND max_lat >= @south AND min_lat <= @north AND max_lng >= @west AND min_lng <= @east)";
            }
            // Antimeridian wrap
            return "(min_lat IS NOT NULL AND max_lat >= @south AND min_lat <= @north AND (max_lng >= @west OR min_lng <= @east))";
        };

        const selectCols = isBorderTheme
            ? 'id, vrsta, podvrsta, razred, vrijeme0, vrijeme1, tacke0, tacke, opis, COALESCE(broj, 1) AS broj'
            : 'id, vrsta, podvrsta, razred, vrijeme0, vrijeme1, tacke0, tacke, COALESCE(broj, 1) AS broj';

        const mapRowsToFeatures = (rows) => rows.map(row => {
            const props = {
                id: row.id,
                v: row.vrsta,
                p: row.podvrsta,
                r: row.razred,
                v0: row.vrijeme0,
                v1: row.vrijeme1,
                b: parsePositiveBroj(row.broj)
            };
            if (isBorderTheme && row.opis) {
                props.o = row.opis;
            }
            return {
                type: "Feature",
                geometry: {
                    type: row.tacke0,
                    coordinates: JSON.parse(row.tacke)
                },
                properties: props
            };
        });

        const baseWhere = " WHERE " + baseConditions.join(" AND ");
        let payload;

        if (isIdLookup || allowShowAll) {
            const limit = isIdLookup ? 1 : SEARCH_SHOW_ALL_LIMIT;
            const reqQuery = bindBaseParams(pool.request());
            const result = await reqQuery.query(
                `SELECT ${selectCols} FROM ${tableName}${baseWhere} LIMIT ${limit + 1}`
            );
            const truncated = !isIdLookup && result.recordset.length > limit;
            const rows = truncated ? result.recordset.slice(0, limit) : result.recordset;
            const totalWeight = koristiBroj
                ? rows.reduce((acc, r) => acc + parsePositiveBroj(r.broj), 0)
                : rows.length;

            payload = {
                type: "FeatureCollection",
                mode: "features",
                viewportMode: false,
                showAll: allowShowAll,
                koristiBroj,
                totalCount: rows.length,
                bboxCount: rows.length,
                totalWeight,
                bboxWeight: totalWeight,
                truncated,
                features: mapRowsToFeatures(rows)
            };
        } else {
            // Compute totalCount + totalWeight (and overall bounds on initial search without bbox)
            const totalReq = bindBaseParams(pool.request());
            const totalSql = bbox
                ? `SELECT COUNT(*)::int AS cnt, COALESCE(SUM(COALESCE(broj, 1)), 0)::bigint AS weight_sum FROM ${tableName}${baseWhere}`
                : `SELECT COUNT(*)::int AS cnt, COALESCE(SUM(COALESCE(broj, 1)), 0)::bigint AS weight_sum, MIN(min_lat) AS south, MAX(max_lat) AS north, MIN(min_lng) AS west, MAX(max_lng) AS east FROM ${tableName}${baseWhere}`;

            const bboxWhere = bbox ? (baseWhere + " AND " + buildBboxCondition(bbox)) : baseWhere;

            let totalRow;
            let bboxCount;
            let bboxWeight;

            if (bbox) {
                const bboxCountReq = bindBboxParams(bindBaseParams(pool.request()), bbox);
                const [totalRes, bboxRes] = await Promise.all([
                    totalReq.query(totalSql),
                    bboxCountReq.query(`SELECT COUNT(*)::int AS cnt, COALESCE(SUM(COALESCE(broj, 1)), 0)::bigint AS weight_sum FROM ${tableName}${bboxWhere}`)
                ]);
                totalRow = totalRes.recordset[0] || { cnt: 0, weight_sum: 0 };
                bboxCount = parseInt(bboxRes.recordset[0]?.cnt, 10) || 0;
                bboxWeight = Number(bboxRes.recordset[0]?.weight_sum) || 0;
            } else {
                const totalRes = await totalReq.query(totalSql);
                totalRow = totalRes.recordset[0] || { cnt: 0, weight_sum: 0 };
                bboxCount = parseInt(totalRow.cnt, 10) || 0;
                bboxWeight = Number(totalRow.weight_sum) || 0;
            }

            const totalCount = parseInt(totalRow.cnt, 10) || 0;
            const totalWeight = Number(totalRow.weight_sum) || 0;
            const overallBounds = (!bbox && totalRow.south !== null && totalRow.south !== undefined && totalRow.north !== null)
                ? {
                    south: Number(totalRow.south),
                    north: Number(totalRow.north),
                    west: Number(totalRow.west),
                    east: Number(totalRow.east)
                }
                : null;

            const effectiveDirectLimit = isBorderTheme ? SEARCH_SHOW_ALL_LIMIT : SEARCH_DIRECT_LIMIT;
            const viewportMode = totalCount > effectiveDirectLimit;

            if (bboxCount === 0) {
                payload = {
                    type: "FeatureCollection",
                    mode: "features",
                    viewportMode,
                    koristiBroj,
                    totalCount,
                    bboxCount: 0,
                    totalWeight,
                    bboxWeight: 0,
                    bounds: overallBounds,
                    truncated: false,
                    features: []
                };
            } else if (bboxCount <= effectiveDirectLimit) {
                const featReq = bbox
                    ? bindBboxParams(bindBaseParams(pool.request()), bbox)
                    : bindBaseParams(pool.request());
                const featRes = await featReq.query(
                    `SELECT ${selectCols} FROM ${tableName}${bboxWhere} LIMIT ${effectiveDirectLimit}`
                );
                const actualBboxWeight = koristiBroj
                    ? featRes.recordset.reduce((acc, r) => acc + parsePositiveBroj(r.broj), 0)
                    : featRes.recordset.length;
                payload = {
                    type: "FeatureCollection",
                    mode: "features",
                    viewportMode,
                    koristiBroj,
                    totalCount,
                    bboxCount: featRes.recordset.length,
                    totalWeight,
                    bboxWeight: actualBboxWeight,
                    bounds: overallBounds,
                    truncated: false,
                    features: mapRowsToFeatures(featRes.recordset)
                };
            } else {
                // > 1500 items in current scope: return server-side grid clusters only (no raw items)
                let effectiveZoom = parsedZoom;
                if (effectiveZoom === null) {
                    if (overallBounds) {
                        const span = Math.max(
                            Math.abs(overallBounds.north - overallBounds.south),
                            Math.abs(overallBounds.east - overallBounds.west),
                            0.05
                        );
                        effectiveZoom = Math.max(2, Math.min(12, Math.floor(Math.log2(360 / span))));
                    } else {
                        effectiveZoom = 6;
                    }
                }
                const gridDeg = Math.max(0.002, 360 / Math.pow(2, effectiveZoom) / 6);

                const clusterReq = bbox
                    ? bindBboxParams(bindBaseParams(pool.request()), bbox)
                    : bindBaseParams(pool.request());
                clusterReq.input('gridDeg', sql.Float, gridDeg);

                const clusterWhere = bboxWhere + " AND min_lat IS NOT NULL AND max_lat IS NOT NULL AND min_lng IS NOT NULL AND max_lng IS NOT NULL";
                const clusterRes = await clusterReq.query(`
                    SELECT
                        COUNT(*)::int AS items,
                        SUM(COALESCE(broj, 1))::bigint AS weight_sum,
                        AVG((min_lat + max_lat) / 2.0) AS lat,
                        AVG((min_lng + max_lng) / 2.0) AS lng,
                        MIN(min_lat) AS south,
                        MAX(max_lat) AS north,
                        MIN(min_lng) AS west,
                        MAX(max_lng) AS east
                    FROM ${tableName}${clusterWhere}
                    GROUP BY
                        FLOOR(((min_lat + max_lat) / 2.0) / @gridDeg),
                        FLOOR(((min_lng + max_lng) / 2.0) / @gridDeg)
                `);

                const clusters = clusterRes.recordset.map(r => {
                    const items = parseInt(r.items, 10) || 0;
                    const weightSum = Number(r.weight_sum) || items;
                    return {
                        count: koristiBroj ? weightSum : items,
                        items,
                        lat: Number(r.lat),
                        lng: Number(r.lng),
                        south: Number(r.south),
                        north: Number(r.north),
                        west: Number(r.west),
                        east: Number(r.east)
                    };
                });

                payload = {
                    type: "FeatureCollection",
                    mode: "clusters",
                    viewportMode: true,
                    koristiBroj,
                    totalCount,
                    bboxCount,
                    totalWeight,
                    bboxWeight,
                    bounds: overallBounds,
                    truncated: false,
                    features: [],
                    clusters
                };
            }
        }

        // Store in short-TTL LRU-like cache
        if (searchResultsCache.size >= SEARCH_CACHE_MAX_ENTRIES) {
            const oldestKey = searchResultsCache.keys().next().value;
            if (oldestKey !== undefined) searchResultsCache.delete(oldestKey);
        }
        searchResultsCache.set(cacheKey, {
            expiresAt: Date.now() + SEARCH_CACHE_TTL_MS,
            payload
        });

        res.json(payload);

    } catch (err) {
        console.error(err);
        res.status(500).send(err.message);
    } finally {
        const remaining = (activeSearchesByIp.get(clientIp) || 1) - 1;
        if (remaining <= 0) {
            activeSearchesByIp.delete(clientIp);
        } else {
            activeSearchesByIp.set(clientIp, remaining);
        }
    }
});


// ============================================
// Web Push (VAPID) Configuration & Helpers
// ============================================
const VAPID_PUBLIC_KEY = (process.env.VAPID_PUBLIC_KEY || '').trim();
const VAPID_PRIVATE_KEY = (process.env.VAPID_PRIVATE_KEY || '').trim();
const VAPID_SUBJECT = (process.env.VAPID_SUBJECT || 'mailto:kontakt@karta.srb').trim();
const isWebPushConfigured = Boolean(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY);

if (isWebPushConfigured) {
    try {
        webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
        console.log('✓ Web Push (VAPID) configured');
    } catch (vapidErr) {
        console.error('Failed to configure Web Push VAPID details:', vapidErr.message);
    }
} else {
    console.warn('Web Push (VAPID) keys not set in environment; push delivery disabled.');
}

function normalizeNotificationChannel(value) {
    const v = String(value || '').trim().toLowerCase();
    if (v === 'push' || v === 'oba' || v === 'email') return v;
    return 'email';
}

async function ensurePushNotificationSchema() {
    try {
        const pool = await poolPromise;
        await pool.request().query(`
            ALTER TABLE korisnik ADD COLUMN IF NOT EXISTS kanal_obavjestenja VARCHAR(16) NOT NULL DEFAULT 'email'
        `);
        await pool.request().query(`
            CREATE TABLE IF NOT EXISTS push_subscriptions (
                id SERIAL PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES korisnik(id) ON DELETE CASCADE,
                endpoint TEXT NOT NULL UNIQUE,
                p256dh TEXT NOT NULL,
                auth TEXT NOT NULL,
                user_agent VARCHAR(255),
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                last_used_at TIMESTAMPTZ
            )
        `);
        await pool.request().query(`
            CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_id ON push_subscriptions(user_id)
        `);
        console.log('Push notification schema ensured');
    } catch (err) {
        console.error('Error ensuring push notification schema:', err);
    }
}

async function getUserPushSubscriptionCount(pool, userId) {
    try {
        const res = await pool.request()
            .input('userId', sql.Int, userId)
            .query('SELECT COUNT(*)::int AS cnt FROM push_subscriptions WHERE user_id = @userId');
        return Number(res.recordset[0]?.cnt || 0);
    } catch (err) {
        return 0;
    }
}

function describePushDevice(userAgent, endpoint) {
    const ua = String(userAgent || '');
    let os = 'Уређај';
    if (/iPad/i.test(ua)) os = 'iPad';
    else if (/iPhone/i.test(ua)) os = 'iPhone';
    else if (/Android/i.test(ua)) os = 'Android';
    else if (/Windows/i.test(ua)) os = 'Windows';
    else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
    else if (/Linux/i.test(ua)) os = 'Linux';

    let browser = 'Прегледач';
    if (/EdgA?\/|Edge\//i.test(ua)) browser = 'Edge';
    else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
    else if (/SamsungBrowser/i.test(ua)) browser = 'Samsung';
    else if (/Firefox\/|FxiOS/i.test(ua)) browser = 'Firefox';
    else if (/Chrome\/|CriOS/i.test(ua)) browser = 'Chrome';
    else if (/Safari\//i.test(ua)) browser = 'Safari';

    let service = '—';
    try {
        const host = new URL(String(endpoint || '')).hostname.toLowerCase();
        if (host.includes('googleapis.com') || host.includes('fcm')) service = 'Google FCM';
        else if (host.includes('apple.com')) service = 'Apple Push';
        else if (host.includes('mozilla.com')) service = 'Mozilla Push';
        else if (host.includes('windows.com')) service = 'Windows WNS';
        else service = host || '—';
    } catch (e) {}

    return {
        os,
        browser,
        service,
        isMobile: os === 'Android' || os === 'iPhone' || os === 'iPad',
        label: `${os} · ${browser}`
    };
}

async function sendPushToUser(pool, userId, payload) {
    if (!isWebPushConfigured || !userId) {
        return { attempted: 0, delivered: 0, deliveredDevices: [], failedDevices: [] };
    }
    try {
        const subsRes = await pool.request()
            .input('userId', sql.Int, userId)
            .query('SELECT id, endpoint, p256dh, auth, user_agent FROM push_subscriptions WHERE user_id = @userId');

        const subs = subsRes.recordset || [];
        if (subs.length === 0) {
            return { attempted: 0, delivered: 0, deliveredDevices: [], failedDevices: [] };
        }

        const jsonPayload = JSON.stringify({
            title: payload.title || 'Карта.СРБ',
            body: payload.body || '',
            url: payload.url || '/karta.html',
            tag: payload.tag || 'karta-general',
            renotify: Boolean(payload.renotify),
            icon: '/slike/pwa/icon-192.png',
            badge: '/slike/pwa/icon-192.png'
        });

        let delivered = 0;
        const deliveredDevices = [];
        const failedDevices = [];
        for (const sub of subs) {
            const devInfo = describePushDevice(sub.user_agent, sub.endpoint);
            const pushSub = {
                endpoint: sub.endpoint,
                keys: {
                    p256dh: sub.p256dh,
                    auth: sub.auth
                }
            };
            try {
                await webpush.sendNotification(pushSub, jsonPayload, { TTL: 86400, urgency: 'high' });
                delivered++;
                deliveredDevices.push(devInfo.label);
                pool.request()
                    .input('subId', sql.Int, sub.id)
                    .query('UPDATE push_subscriptions SET last_used_at = NOW() WHERE id = @subId')
                    .catch(() => {});
            } catch (pushErr) {
                const statusCode = pushErr.statusCode;
                failedDevices.push({ label: devInfo.label, statusCode: statusCode || null });
                if (statusCode === 404 || statusCode === 410) {
                    // Subscription expired or revoked -> clean up
                    await pool.request()
                        .input('subId', sql.Int, sub.id)
                        .query('DELETE FROM push_subscriptions WHERE id = @subId')
                        .catch(() => {});
                } else {
                    console.warn(`Web Push delivery error (user=${userId}, status=${statusCode}):`, pushErr.message);
                }
            }
        }
        return { attempted: subs.length, delivered, deliveredDevices, failedDevices };
    } catch (err) {
        console.error('Error in sendPushToUser:', err);
        return { attempted: 0, delivered: 0, deliveredDevices: [], failedDevices: [] };
    }
}

// Push Notification API endpoints
app.get('/api/push/config', (req, res) => {
    res.json({
        enabled: isWebPushConfigured,
        publicKey: isWebPushConfigured ? VAPID_PUBLIC_KEY : null
    });
});

app.get('/api/push/status', async (req, res) => {
    try {
        const pool = await poolPromise;
        const userId = req.session.user.id;
        const subsRes = await pool.request()
            .input('id', sql.Int, userId)
            .query(`
                SELECT id, endpoint, user_agent, created_at, last_used_at
                FROM push_subscriptions
                WHERE user_id = @id
                ORDER BY COALESCE(last_used_at, created_at) DESC
            `);
        const devices = (subsRes.recordset || []).map(row => ({
            id: row.id,
            ...describePushDevice(row.user_agent, row.endpoint),
            created_at: row.created_at,
            last_used_at: row.last_used_at,
            endpoint_tail: String(row.endpoint || '').slice(-16)
        }));
        const channelRes = await pool.request()
            .input('id', sql.Int, userId)
            .query("SELECT COALESCE(kanal_obavjestenja, 'email') AS kanal_obavjestenja FROM korisnik WHERE id = @id");
        res.set('Cache-Control', 'no-store');
        res.json({
            enabled: isWebPushConfigured,
            subscriptionCount: devices.length,
            devices,
            kanal_obavjestenja: normalizeNotificationChannel(channelRes.recordset[0]?.kanal_obavjestenja)
        });
    } catch (err) {
        console.error('Error fetching push status:', err);
        res.status(500).json({ error: 'Грешка при провјери статуса „пуш“ обавјештења' });
    }
});

app.delete('/api/push/subscriptions/:subId', async (req, res) => {
    const subId = parseInt(req.params.subId, 10);
    if (!Number.isInteger(subId) || subId <= 0) {
        return res.status(400).json({ error: 'Неисправан ID уређаја' });
    }
    try {
        const pool = await poolPromise;
        const userId = req.session.user.id;
        await pool.request()
            .input('subId', sql.Int, subId)
            .input('userId', sql.Int, userId)
            .query('DELETE FROM push_subscriptions WHERE id = @subId AND user_id = @userId');
        const count = await getUserPushSubscriptionCount(pool, userId);
        res.json({ success: true, subscriptionCount: count });
    } catch (err) {
        console.error('Error deleting push subscription by id:', err);
        res.status(500).json({ error: 'Грешка при уклањању уређаја' });
    }
});

app.put('/api/push/channel', async (req, res) => {
    try {
        const channel = normalizeNotificationChannel(req.body?.kanal_obavjestenja);
        const pool = await poolPromise;
        await pool.request()
            .input('id', sql.Int, req.session.user.id)
            .input('channel', sql.NVarChar, channel)
            .query('UPDATE korisnik SET kanal_obavjestenja = @channel WHERE id = @id');
        res.json({ success: true, kanal_obavjestenja: channel });
    } catch (err) {
        console.error('Error updating notification channel:', err);
        res.status(500).json({ error: 'Грешка при чувању начина пријема обавјештења' });
    }
});

app.post('/api/push/subscribe', async (req, res) => {
    if (!isWebPushConfigured) {
        return res.status(503).json({ error: '„Пуш“ обавјештења нису конфигурисана на серверу' });
    }
    const sub = req.body?.subscription;
    const endpoint = sub?.endpoint;
    const p256dh = sub?.keys?.p256dh;
    const auth = sub?.keys?.auth;
    const userAgent = String(req.body?.userAgent || req.headers['user-agent'] || '').slice(0, 250);

    if (!endpoint || !p256dh || !auth) {
        return res.status(400).json({ error: 'Неисправни подаци за „пуш“ претплату' });
    }

    try {
        const pool = await poolPromise;
        const userId = req.session.user.id;
        await pool.request()
            .input('userId', sql.Int, userId)
            .input('endpoint', sql.NVarChar, endpoint)
            .input('p256dh', sql.NVarChar, p256dh)
            .input('auth', sql.NVarChar, auth)
            .input('userAgent', sql.NVarChar, userAgent)
            .query(`
                INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, user_agent, created_at, last_used_at)
                VALUES (@userId, @endpoint, @p256dh, @auth, @userAgent, NOW(), NOW())
                ON CONFLICT (endpoint) DO UPDATE SET
                    user_id = EXCLUDED.user_id,
                    p256dh = EXCLUDED.p256dh,
                    auth = EXCLUDED.auth,
                    user_agent = EXCLUDED.user_agent,
                    last_used_at = NOW()
            `);

        const count = await getUserPushSubscriptionCount(pool, userId);
        res.json({ success: true, subscriptionCount: count });
    } catch (err) {
        console.error('Error saving push subscription:', err);
        res.status(500).json({ error: 'Грешка при чувању „пуш“ претплате' });
    }
});

app.post('/api/push/unsubscribe', async (req, res) => {
    const endpoint = req.body?.endpoint;
    if (!endpoint) {
        return res.status(400).json({ error: 'Недостаје endpoint претплате' });
    }
    try {
        const pool = await poolPromise;
        const userId = req.session.user.id;
        await pool.request()
            .input('userId', sql.Int, userId)
            .input('endpoint', sql.NVarChar, endpoint)
            .query('DELETE FROM push_subscriptions WHERE user_id = @userId AND endpoint = @endpoint');
        const count = await getUserPushSubscriptionCount(pool, userId);
        res.json({ success: true, subscriptionCount: count });
    } catch (err) {
        console.error('Error removing push subscription:', err);
        res.status(500).json({ error: 'Грешка при уклањању „пуш“ претплате' });
    }
});

app.post('/api/push/test', async (req, res) => {
    if (!isWebPushConfigured) {
        return res.status(503).json({ error: '„Пуш“ обавјештења нису конфигурисана на серверу' });
    }
    try {
        const pool = await poolPromise;
        const userId = req.session.user.id;
        const result = await sendPushToUser(pool, userId, {
            title: 'Карта.СРБ — Пробно обавјештење',
            body: '„Пуш“ обавјештења на овом уређају раде исправно!',
            url: '/karta.html',
            tag: 'karta-test',
            renotify: true
        });
        if (result.delivered === 0) {
            return res.status(400).json({ error: 'Нема активног уређаја за пријем „пуш“ обавјештења.' });
        }
        res.json({
            success: true,
            delivered: result.delivered,
            deliveredDevices: result.deliveredDevices || []
        });
    } catch (err) {
        console.error('Error sending test push:', err);
        res.status(500).json({ error: 'Грешка при слању пробног „пуш“ обавјештења' });
    }
});

// Comment email notification helpers (direct recipient only + 20-min cooldown)
const COMMENT_EMAIL_COOLDOWN_MS = 20 * 60 * 1000;
const commentEmailCooldown = new Map();

function escapeEmailHtml(value) {
    return String(value || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

async function ensureCommentNotificationSchema() {
    try {
        const pool = await poolPromise;
        await pool.request().query(`
            ALTER TABLE korisnik ADD COLUMN IF NOT EXISTS obavjestenja_misljenja SMALLINT NOT NULL DEFAULT 1
        `);
        await pool.request().query(`
            ALTER TABLE comments ADD COLUMN IF NOT EXISTS target_owner_id INTEGER
        `);

        // Backfill target_owner_id for existing top-level comments on dogadjaji
        await pool.request().query(`
            UPDATE comments c
            SET target_owner_id = d.korisnik_id
            FROM dogadjaji d
            WHERE c.target_owner_id IS NULL
              AND c.parent IS NULL
              AND c.target_type = 'dogadjaji'
              AND c.target_id = d.id
              AND d.korisnik_id IS NOT NULL
        `);

        // Backfill target_owner_id for existing top-level comments on theme items
        const themesRes = await pool.request().query('SELECT id FROM teme');
        for (const row of themesRes.recordset) {
            const temaId = parseInt(row.id, 10);
            if (!Number.isInteger(temaId)) continue;
            try {
                await pool.request().query(`
                    UPDATE comments c
                    SET target_owner_id = s.dodao
                    FROM table_${temaId} s
                    WHERE c.target_owner_id IS NULL
                      AND c.parent IS NULL
                      AND (c.target_type = '${temaId}' OR c.target_type = 'Table_${temaId}')
                      AND c.target_id = s.id
                      AND s.dodao IS NOT NULL
                `);
            } catch (tableErr) {
                // Skip if theme table does not exist
            }
        }
        console.log('Comment notification schema ensured');
    } catch (err) {
        console.error('Error ensuring comment notification schema:', err);
    }
}

async function resolveCommentTargetInfo(pool, table, targetId) {
    const tableStr = String(table || '').trim();
    const numericId = parseInt(targetId, 10);
    if (!Number.isInteger(numericId)) {
        return { ownerId: null, targetLabel: 'уноса' };
    }

    if (tableStr === 'dogadjaji') {
        const res = await pool.request()
            .input('targetId', sql.Int, numericId)
            .query('SELECT korisnik_id FROM dogadjaji WHERE id = @targetId');
        return {
            ownerId: res.recordset[0]?.korisnik_id || null,
            targetLabel: 'догађаја'
        };
    }

    const temaMatch = tableStr.match(/^(?:Table_)?(\d+)$/i);
    if (temaMatch) {
        const temaId = parseInt(temaMatch[1], 10);
        let ownerId = null;
        let temaNaziv = '';
        try {
            const itemRes = await pool.request()
                .input('targetId', sql.Int, numericId)
                .query(`SELECT dodao FROM Table_${temaId} WHERE id = @targetId`);
            ownerId = itemRes.recordset[0]?.dodao || null;
        } catch (err) {
            console.warn(`Could not resolve owner for Table_${temaId} #${numericId}:`, err.message);
        }
        try {
            const temaRes = await pool.request()
                .input('temaId', sql.Int, temaId)
                .query('SELECT naziv FROM teme WHERE id = @temaId');
            temaNaziv = temaRes.recordset[0]?.naziv || '';
        } catch (err) {
            // Ignore theme name lookup failure
        }
        return {
            ownerId,
            targetLabel: temaNaziv ? `теме „${temaNaziv}“` : 'теме'
        };
    }

    return { ownerId: null, targetLabel: 'уноса' };
}

async function sendCommentNotificationEmail({ pool, parent, table, targetId, targetInfo, commenterId, commenterName }) {
    try {
        let recipientId = null;
        let notificationTargetLabel = targetInfo.targetLabel;

        if (parent) {
            // Reply to an existing comment -> notify ONLY the parent comment author
            const parentRes = await pool.request()
                .input('parentId', sql.Int, parent)
                .query('SELECT creator FROM comments WHERE id = @parentId');
            recipientId = parentRes.recordset[0]?.creator || null;
            notificationTargetLabel = 'мишљења';
        } else {
            // Top-level comment -> notify ONLY the owner of the theme item or event
            recipientId = targetInfo.ownerId;
        }

        if (!recipientId || Number(recipientId) === Number(commenterId)) {
            return;
        }

        const cooldownKey = `${recipientId}:${table}:${targetId}:${parent ? 'reply' : 'item'}`;
        const now = Date.now();
        const lastSent = commentEmailCooldown.get(cooldownKey);
        if (lastSent && (now - lastSent) < COMMENT_EMAIL_COOLDOWN_MS) {
            return;
        }

        const recipientRes = await pool.request()
            .input('recipientId', sql.Int, recipientId)
            .query("SELECT eposta, COALESCE(obavjestenja_misljenja, 1) AS obavjestenja_misljenja, COALESCE(kanal_obavjestenja, 'email') AS kanal_obavjestenja FROM korisnik WHERE id = @recipientId");

        const recipient = recipientRes.recordset[0];
        if (!recipient || Number(recipient.obavjestenja_misljenja) !== 1) {
            return;
        }

        const channel = normalizeNotificationChannel(recipient.kanal_obavjestenja);
        if (channel === 'email' && !recipient.eposta) {
            return;
        }

        commentEmailCooldown.set(cooldownKey, now);
        // Prune stale cooldown entries occasionally
        if (commentEmailCooldown.size > 500) {
            for (const [k, ts] of commentEmailCooldown.entries()) {
                if (now - ts >= COMMENT_EMAIL_COOLDOWN_MS) commentEmailCooldown.delete(k);
            }
        }

        let pushDelivered = 0;
        if (channel === 'push' || channel === 'oba') {
            const pushResult = await sendPushToUser(pool, recipientId, {
                title: 'Ново мишљење — Карта.СРБ',
                body: `Корисник „${commenterName || 'Корисник'}“ је дао мишљење у вези ${notificationTargetLabel}.`,
                url: '/karta.html',
                tag: `comment-${table}-${targetId}`,
                renotify: true
            });
            pushDelivered = pushResult.delivered;
        }

        const shouldSendEmail =
            Boolean(recipient.eposta) &&
            (channel === 'email' || channel === 'oba' || (channel === 'push' && pushDelivered === 0));

        if (shouldSendEmail) {
            const safeCommenter = escapeEmailHtml(commenterName || 'Корисник');
            const safeTarget = escapeEmailHtml(notificationTargetLabel);

            await sendEmail({
                to: recipient.eposta,
                subject: 'Ново мишљење на ваш унос — karta.srb',
                html: `
                <p>Поштовани,</p>
                <p>Корисник <strong>„${safeCommenter}“</strong> је дао мишљење у вези ${safeTarget} које сте унели на странама <a href="https://karta.srb">karta.srb</a>.</p>
                <p>Поштујте свачије мишљење и будите благонаклони у опхођењу.</p>
                <p style="font-size: 12px; color: #666; margin-top: 20px;">
                    Ова обавјештења можете у сваком тренутку искључити или пребацити на „пуш“ обавјештења на страни „Корисник“ на <a href="https://karta.srb">karta.srb</a>.
                </p>
            `
            });
        }
    } catch (err) {
        console.error('Error sending comment notification email:', err);
    }
}

// POST /api/comments (Create new comment)
app.post('/api/comments', async (req, res) => {
    const { parent, content, pings, table, id } = req.body;

    if (!req.session.user) {
        return res.status(401).json({ error: 'Morate biti prijavljeni' });
    }

    const creator = req.session.user.id;
    const fullname = req.session.user.fullname || req.session.user.ime; // Adjust based on user session structure

    // Fetch fresh profile picture from DB in case it was just updated
    let profile_picture_url;
    try {
        const pool = await poolPromise;
        const userRes = await pool.request()
            .input('uid', sql.Int, creator)
            .query('SELECT slika_url FROM korisnik WHERE id = @uid');

        if (userRes.recordset.length > 0) {
            profile_picture_url = userRes.recordset[0].slika_url;
        }
    } catch (e) {
        console.error('Error fetching fresh profile pic for comment:', e);
    }

    if (!profile_picture_url) {
        profile_picture_url = req.session.user.slika_url || 'https://viima-app.s3.amazonaws.com/media/public/defaults/user-icon.png';
    }

    const commentPerms = await getUserPermissions(req.session.user.id);
    if (!commentPerms || commentPerms.isBlocked) {
        return res.status(403).json({ error: 'Ваш налог је блокиран' });
    }
    const created_by_admin = commentPerms.isOwner;

    // Validate target
    if (!table || !id) {
        return res.status(400).json({ error: "Missing target parameters" });
    }

    try {
        const pool = await poolPromise;
        const targetInfo = await resolveCommentTargetInfo(pool, table, id);

        const result = await pool.request()
            .input('parent', sql.Int, parent)
            .input('target_type', sql.NVarChar, table)
            .input('target_id', sql.Int, id)
            .input('target_owner_id', sql.Int, targetInfo.ownerId)
            .input('content', sql.NVarChar, content)
            .input('creator', sql.Int, creator)
            .input('fullname', sql.NVarChar, fullname)
            .input('profile_picture_url', sql.NVarChar, profile_picture_url)
            .input('created_by_admin', sql.Bit, created_by_admin)
            .query(`
                INSERT INTO comments (parent, target_type, target_id, target_owner_id, created, modified, content, creator, fullname, profile_picture_url, created_by_admin, upvote_count, is_new)
                VALUES (@parent, @target_type, @target_id, @target_owner_id, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, @content, @creator, @fullname, @profile_picture_url, @created_by_admin, 0, true)
                RETURNING *
            `);

        // Add 'user_has_upvoted' = false for the response since the creator hasn't upvoted yet
        const newComment = result.recordset[0];
        newComment.user_has_upvoted = false;
        newComment.user_has_downvoted = false;
        newComment.created_by_current_user = true;

        // Apply fallback logic for session user fields (since INSERTED.* only has stored comment fields)
        newComment.korisnik = req.session.user.korisnik;
        newComment.eposta = req.session.user.eposta;
        newComment.ime = req.session.user.ime;
        newComment.prezime = req.session.user.prezime;

        newComment.fullname = newComment.korisnik || (newComment.ime ? (newComment.ime + (newComment.prezime ? ' ' + newComment.prezime : '')) : (newComment.eposta ? newComment.eposta.split('@')[0] : (newComment.fullname || 'Anonymous')));

        res.json(newComment);

        // Send email notification asynchronously without delaying the API response
        sendCommentNotificationEmail({
            pool,
            parent,
            table,
            targetId: id,
            targetInfo,
            commenterId: creator,
            commenterName: newComment.fullname
        });
    } catch (err) {
        console.error(err);
        res.status(500).send(err.message);
    }
});

// PUT /api/comments/:id (Update comment)
app.put('/api/comments/:id', async (req, res) => {
    const { id } = req.params;
    const { content } = req.body;

    if (!req.session.user) {
        return res.status(401).json({ error: 'Morate biti prijavljeni' });
    }

    try {
        const pool = await poolPromise;

        // Verifikacija da je korisnik vlasnik komentara
        const check = await pool.request()
            .input('id', sql.Int, id)
            .query('SELECT creator FROM comments WHERE id = @id');

        if (check.recordset.length === 0) return res.status(404).json({ error: "Comment not found" });
        if (check.recordset[0].creator !== req.session.user.id && !req.session.user.admin) {
            return res.status(403).json({ error: "Not authorized" });
        }

        const result = await pool.request()
            .input('id', sql.Int, id)
            .input('content', sql.NVarChar, content)
            .query(`
                UPDATE comments
                SET content = @content, modified = GETUTCDATE()
                OUTPUT INSERTED.*
                WHERE id = @id
            `);

        res.json(result.recordset[0]);
    } catch (err) {
        console.error(err);
        res.status(500).send(err.message);
    }
});

// DELETE /api/comments/:id (Delete comment RECURSIVELY)
app.delete('/api/comments/:id', async (req, res) => {
    const { id } = req.params;

    if (!req.session.user) {
        return res.status(401).json({ error: 'Morate biti prijavljeni' });
    }

    try {
        const pool = await poolPromise;

        // Verifikacija da je korisnik vlasnik komentara ILI admin
        const check = await pool.request()
            .input('id', sql.Int, id)
            .query('SELECT creator FROM comments WHERE id = @id');

        if (check.recordset.length === 0) return res.status(404).json({ error: "Comment not found" });

        const commentPerms = await getUserPermissions(req.session.user.id, pool);
        if (!commentPerms || commentPerms.isBlocked) {
            return res.status(403).json({ error: 'Ваш налог је блокиран' });
        }

        const isOwner = check.recordset[0].creator === req.session.user.id;
        const isAdmin = commentPerms.isOwner;

        if (!isOwner && !isAdmin) {
            return res.status(403).json({ error: "Not authorized" });
        }

        // Recursive delete using CTE
        // 1. Find all descendant IDs
        // 2. Delete upvotes for all those IDs
        // 3. Delete the comments

        await pool.request()
            .input('rootId', sql.Int, id)
            .query(`
                WITH RECURSIVE descendants AS (
                    SELECT id FROM comments WHERE id = @rootId
                    UNION ALL
                    SELECT c.id FROM comments c
                    INNER JOIN descendants d ON c.parent = d.id
                )
                DELETE FROM comment_upvotes WHERE comment_id IN (SELECT id FROM descendants);
            `);

        await pool.request()
            .input('rootId', sql.Int, id)
            .query(`
                WITH RECURSIVE descendants AS (
                    SELECT id FROM comments WHERE id = @rootId
                    UNION ALL
                    SELECT c.id FROM comments c
                    INNER JOIN descendants d ON c.parent = d.id
                )
                DELETE FROM comment_downvotes WHERE comment_id IN (SELECT id FROM descendants);
            `);

        await pool.request()
            .input('rootId', sql.Int, id)
            .query(`
                WITH RECURSIVE descendants AS (
                    SELECT id FROM comments WHERE id = @rootId
                    UNION ALL
                    SELECT c.id FROM comments c
                    INNER JOIN descendants d ON c.parent = d.id
                )
                DELETE FROM comments WHERE id IN (SELECT id FROM descendants);
            `);

        res.sendStatus(200);
    } catch (err) {
        console.error(err);
        res.status(500).send(err.message);
    }
});

// POST /api/comments/:id/upvote (Upvote comment)
app.post('/api/comments/:id/upvote', async (req, res) => {
    const { id } = req.params;

    if (!req.session.user) {
        return res.status(401).json({ error: 'Morate biti prijavljeni' });
    }

    const userId = req.session.user.id;

    try {
        const pool = await poolPromise;

        const commentExists = await pool.request()
            .input('cid', sql.Int, id)
            .query('SELECT id FROM comments WHERE id = @cid');
        if (commentExists.recordset.length === 0) {
            return res.status(404).json({ error: 'Comment not found' });
        }

        // Check current state
        const upvoteCheck = await pool.request()
            .input('cid', sql.Int, id)
            .input('uid', sql.Int, userId)
            .query('SELECT id FROM comment_upvotes WHERE comment_id = @cid AND user_id = @uid');
        const hasUpvoted = upvoteCheck.recordset.length > 0;

        const downvoteCheck = await pool.request()
            .input('cid', sql.Int, id)
            .input('uid', sql.Int, userId)
            .query('SELECT id FROM comment_downvotes WHERE comment_id = @cid AND user_id = @uid');
        const hasDownvoted = downvoteCheck.recordset.length > 0;

        const transaction = new sql.Transaction(pool);
        await transaction.begin();
        const request = new sql.Request(transaction);

        try {
            // If already upvoted, remove upvote (toggle off)
            if (hasUpvoted) {
                await request.query(`
                    DELETE FROM comment_upvotes WHERE comment_id = ${id} AND user_id = ${userId};
                    UPDATE comments SET upvote_count = GREATEST(COALESCE(upvote_count, 0) - 1, 0) WHERE id = ${id};
               `);
            } else {
                // If downvoted, remove downvote first
                if (hasDownvoted) {
                    await request.query(`
                        DELETE FROM comment_downvotes WHERE comment_id = ${id} AND user_id = ${userId};
                        UPDATE comments SET downvote_count = GREATEST(COALESCE(downvote_count, 0) - 1, 0) WHERE id = ${id};
                    `);
                }
                // Add upvote
                await request.query(`
                    INSERT INTO comment_upvotes (comment_id, user_id) VALUES (${id}, ${userId});
                    UPDATE comments SET upvote_count = COALESCE(upvote_count, 0) + 1 WHERE id = ${id};
               `);
            }

            await transaction.commit();
        } catch (err) {
            await transaction.rollback();
            throw err;
        }

        // Return updated comment state
        const result = await pool.request()
            .input('id', sql.Int, id)
            .input('userId', sql.Int, userId) // Use param here safe
            .query(`
                SELECT c.*, 
                CASE WHEN cu.user_id IS NOT NULL THEN 1 ELSE 0 END AS user_has_upvoted,
                CASE WHEN cd.user_id IS NOT NULL THEN 1 ELSE 0 END AS user_has_downvoted,
                k.slika_url AS author_picture_url, k.korisnik, k.eposta, k.ime, k.prezime
                FROM comments c
                LEFT JOIN korisnik k ON c.creator = k.id
                LEFT JOIN comment_upvotes cu ON c.id = cu.comment_id AND cu.user_id = @userId
                LEFT JOIN comment_downvotes cd ON c.id = cd.comment_id AND cd.user_id = @userId
                WHERE c.id = @id
             `);

        const updatedComment = result.recordset[0];
        // Ensure boolean conversion if driver doesn't do it (it returns 1/0 for calculated fields sometimes)
        updatedComment.user_has_upvoted = !!updatedComment.user_has_upvoted;
        updatedComment.user_has_downvoted = !!updatedComment.user_has_downvoted;

        // Apply dynamic display name (fallback logic)
        updatedComment.fullname = updatedComment.korisnik || (updatedComment.ime ? (updatedComment.ime + (updatedComment.prezime ? ' ' + updatedComment.prezime : '')) : (updatedComment.eposta ? updatedComment.eposta.split('@')[0] : updatedComment.fullname));

        res.json(updatedComment);
    } catch (err) {
        console.error(err);
        res.status(500).send(err.message);
    }
});

// POST /api/comments/:id/downvote (Downvote comment)
app.post('/api/comments/:id/downvote', async (req, res) => {
    const { id } = req.params;

    if (!req.session.user) {
        return res.status(401).json({ error: 'Morate biti prijavljeni' });
    }

    const userId = req.session.user.id;

    try {
        const pool = await poolPromise;

        const commentExists = await pool.request()
            .input('cid', sql.Int, id)
            .query('SELECT id FROM comments WHERE id = @cid');
        if (commentExists.recordset.length === 0) {
            return res.status(404).json({ error: 'Comment not found' });
        }

        const upvoteCheck = await pool.request()
            .input('cid', sql.Int, id)
            .input('uid', sql.Int, userId)
            .query('SELECT id FROM comment_upvotes WHERE comment_id = @cid AND user_id = @uid');
        const hasUpvoted = upvoteCheck.recordset.length > 0;

        const downvoteCheck = await pool.request()
            .input('cid', sql.Int, id)
            .input('uid', sql.Int, userId)
            .query('SELECT id FROM comment_downvotes WHERE comment_id = @cid AND user_id = @uid');
        const hasDownvoted = downvoteCheck.recordset.length > 0;

        const transaction = new sql.Transaction(pool);
        await transaction.begin();
        const request = new sql.Request(transaction);

        try {
            if (hasDownvoted) {
                // Toggle off
                await request.query(`
                    DELETE FROM comment_downvotes WHERE comment_id = ${id} AND user_id = ${userId};
                    UPDATE comments SET downvote_count = GREATEST(COALESCE(downvote_count, 0) - 1, 0) WHERE id = ${id};
               `);
            } else {
                if (hasUpvoted) {
                    await request.query(`
                        DELETE FROM comment_upvotes WHERE comment_id = ${id} AND user_id = ${userId};
                        UPDATE comments SET upvote_count = GREATEST(COALESCE(upvote_count, 0) - 1, 0) WHERE id = ${id};
                    `);
                }
                await request.query(`
                    INSERT INTO comment_downvotes (comment_id, user_id) VALUES (${id}, ${userId});
                    UPDATE comments SET downvote_count = COALESCE(downvote_count, 0) + 1 WHERE id = ${id};
               `);
            }
            await transaction.commit();
        } catch (err) {
            await transaction.rollback();
            throw err;
        }

        const result = await pool.request()
            .input('id', sql.Int, id)
            .input('userId', sql.Int, userId) // Use param here safe
            .query(`
                SELECT c.*, 
                CASE WHEN cu.user_id IS NOT NULL THEN 1 ELSE 0 END AS user_has_upvoted,
                CASE WHEN cd.user_id IS NOT NULL THEN 1 ELSE 0 END AS user_has_downvoted,
                k.slika_url AS author_picture_url, k.korisnik, k.eposta, k.ime, k.prezime
                FROM comments c
                LEFT JOIN korisnik k ON c.creator = k.id
                LEFT JOIN comment_upvotes cu ON c.id = cu.comment_id AND cu.user_id = @userId
                LEFT JOIN comment_downvotes cd ON c.id = cd.comment_id AND cd.user_id = @userId
                WHERE c.id = @id
             `);

        const updatedComment = result.recordset[0];
        updatedComment.user_has_upvoted = !!updatedComment.user_has_upvoted;
        updatedComment.user_has_downvoted = !!updatedComment.user_has_downvoted;

        // Apply dynamic display name (fallback logic)
        updatedComment.fullname = updatedComment.korisnik || (updatedComment.ime ? (updatedComment.ime + (updatedComment.prezime ? ' ' + updatedComment.prezime : '')) : (updatedComment.eposta ? updatedComment.eposta.split('@')[0] : updatedComment.fullname));

        res.json(updatedComment);

    } catch (err) {
        console.error(err);
        res.status(500).send(err.message);
    }
});

// ============================================
// Zapisi (File Records) API Routes
// ============================================
// GET /api/v2/themes
app.get('/api/v2/themes', async (req, res) => {
    try {
        const pool = await poolPromise;
        const result = await pool.request().query('SELECT id, naziv, opis, zakljucano, COALESCE(vaznost, 0) AS vaznost, COALESCE(aktuelnost, 0) AS aktuelnost, COALESCE(koristi_broj, FALSE) AS koristi_broj FROM teme ORDER BY id');
        console.log('Themes fetched:', result.recordset);
        res.json({ themes: result.recordset });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/v2/theme-options/:tema_id
app.get('/api/v2/theme-options/:tema_id', async (req, res) => {
    try {
        const { tema_id } = req.params;

        // Validate tema_id is a number
        if (!/^\d+$/.test(tema_id)) {
            return res.status(400).json({ error: 'Invalid tema_id parameter' });
        }

        const pool = await poolPromise;

        // Verify tema exists
        const temaCheck = await pool.request()
            .input('tema_id', sql.Int, tema_id)
            .query('SELECT id FROM teme WHERE id = @tema_id');

        if (temaCheck.recordset.length === 0) {
            return res.status(404).json({ error: 'Theme not found' });
        }

        // Fetch all options for this theme (including optional color per option)
        const result = await pool.request()
            .input('tema_id', sql.Int, tema_id)
            .query('SELECT tip, redosled, vrednost, boja FROM teme_opcije WHERE tema_id = @tema_id ORDER BY tip, redosled');

        // Group options and colors by type
        const options = {
            razred: [],
            vrsta: [],
            podvrsta: []
        };
        const colors = {
            razred: [],
            vrsta: [],
            podvrsta: []
        };

        result.recordset.forEach(row => {
            if (options[row.tip]) {
                options[row.tip].push(row.vrednost);
                colors[row.tip].push(row.boja || null);
            }
        });

        // Large themes now use universal bbox + server-side clustering, so extra criteria are no longer required
        const requiresCriteria = false;

        console.log(`Theme options fetched for tema_id ${tema_id}:`, options);
        res.json({ options, colors, requiresCriteria });

    } catch (err) {
        console.error('Error fetching theme options:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// POST /api/teme/insert (Insert new theme data)
app.post('/api/teme/insert', async (req, res) => {
    try {
        // 1. Authenticate
        if (!req.session.user) {
            return res.status(401).json({ error: 'Морате бити пријављени' });
        }

        const { temaId, rows } = req.body;
        const userId = req.session.user.id;

        if (!temaId || !rows || !Array.isArray(rows) || rows.length === 0) {
            return res.status(400).json({ error: 'Неисправни подаци' });
        }

        const tableName = `Table_${temaId}`;
        // Basic SQL injection protection for table name
        if (!/^\d+$/.test(temaId)) {
            return res.status(400).json({ error: "Invalid theme ID" });
        }

        const pool = await poolPromise;

        // Fetch cached user permissions (includes blocked check and per-theme/global auto-approve)
        const perms = await getUserPermissions(userId, pool);
        if (!perms || perms.isBlocked) {
            return res.status(403).json({ error: 'Ваш налог је блокиран' });
        }

        // Check if theme is locked (owner and editors assigned to this theme can still insert)
        const lockCheck = await pool.request()
            .input('temaId', sql.Int, temaId)
            .query('SELECT zakljucano FROM teme WHERE id = @temaId');

        if (lockCheck.recordset.length > 0 && (lockCheck.recordset[0].zakljucano === 1 || lockCheck.recordset[0].zakljucano === true)) {
            if (!perms.canModerateTema(temaId)) {
                return res.status(403).json({ error: 'Тема је тренутно закључана!' });
            }
        }

        const mozeUcitati = perms.canAutoApproveTema(temaId);
        const stanje = mozeUcitati ? '1' : '0';
        const message = mozeUcitati ? 'подаци су учитани' : 'подаци чекају на одобрење';

        // Loop through rows and insert
        for (const row of rows) {
            const request = pool.request();
            // ... (rest of the logic inside loop remains same except the query)
            // Need to repeat some logic because I'm replacing a block

            // Logic for tp and tv (1 if "одређено", 0 if "неодређено")
            const tp = row.dp === 'одређено' ? '1' : (row.prostorno === 'одређено' ? '1' : '0'); // Field name is prostorno in frontend
            const tv = row.vremenski === 'одређено' ? '1' : '0';

            // Logic for kraj (if empty, use pocetak)
            let pocetak = normalizeHistoricalTimestamp(row.pocetak, false);
            let kraj = normalizeHistoricalTimestamp(row.kraj, false);
            if (!kraj) kraj = pocetak;
            if (isHistoricalEndBeforeStart(pocetak, kraj)) {
                return res.status(400).json({ error: 'Вријеме краја мора бити послије почетка!' });
            }

            // Coordinates Conversion (GeoJSON -> WKT)
            let wkt = null;

            let coords = null;
            let type = null;

            if (row.geometry) {
                const geo = row.geometry;
                type = geo.type.toUpperCase();
                coords = geo.coordinates;

                if (type === 'POINT') {
                    // Coordinates: [lng, lat]
                    wkt = `POINT (${coords[0]} ${coords[1]})`;
                } else if (type === 'LINESTRING') {
                    // Coordinates: [[lng, lat], [lng, lat], ...]
                    const points = coords.map(c => `${c[0]} ${c[1]}`).join(', ');
                    wkt = `LINESTRING (${points})`;
                } else if (type === 'POLYGON') {
                    // Coordinates: [[[lng, lat], ...]] (Leaflet usually nests polygons)
                    // WKT expects closed ring (first point == last point)
                    // Leaflet might not close it, but SQL often requires it.
                    // Let's assume input is simple polygon
                    let ring = coords[0];
                    // Check if closed
                    const first = ring[0];
                    const last = ring[ring.length - 1];
                    if (first[0] !== last[0] || first[1] !== last[1]) {
                        ring.push(first);
                    }
                    const points = ring.map(c => `${c[0]} ${c[1]}`).join(', ');
                    wkt = `POLYGON ((${points}))`;
                }
            }

            if (!wkt) {
                // If geometry is required this should be an error, but let's continue or skip
                continue;
            }

            request.input('vrsta', sql.NVarChar, row.vrsta || null);
            request.input('podvrsta', sql.NVarChar, row.podvrsta || null);
            request.input('razred', sql.NVarChar, row.razred);
            request.input('tp', sql.NVarChar, tp);
            request.input('vrijeme0', sql.DateTime2, pocetak);
            request.input('vrijeme1', sql.DateTime2, kraj);
            request.input('tv', sql.NVarChar, tv);
            request.input('opis', sql.NVarChar, row.opis);
            request.input('izvor', sql.NVarChar, row.izvor || null);
            request.input('dodao', sql.Int, userId);
            request.input('zapis', sql.Int, row.zapis ? parseInt(row.zapis) : null);
            // stanje defaults to '0'

            const bbox = computeBboxFromCoords(coords);
            const broj = parsePositiveBroj(row.broj);

            request.input('stanje', sql.NVarChar, stanje);
            request.input('odobrio', sql.Int, mozeUcitati ? userId : null);
            request.input('tacke', sql.NVarChar, JSON.stringify(coords));
            request.input('tacke0', sql.NVarChar, type === 'POINT' ? 'Point' : (type === 'LINESTRING' ? 'LineString' : 'Polygon'));
            request.input('min_lat', sql.Float, bbox ? bbox.min_lat : null);
            request.input('max_lat', sql.Float, bbox ? bbox.max_lat : null);
            request.input('min_lng', sql.Float, bbox ? bbox.min_lng : null);
            request.input('max_lng', sql.Float, bbox ? bbox.max_lng : null);
            request.input('broj', sql.Int, broj);

            // Note: We use query with specific parameter for WKT injection
            const query = `
                INSERT INTO ${tableName} 
                (vrsta, podvrsta, razred, prostorno, tp, vrijeme0, vrijeme1, tv, opis, izvor, dodao, dodao_vrijeme, odobrio, odobrio_vrijeme, zapis, stanje, tacke, tacke0, min_lat, max_lat, min_lng, max_lng, broj)
                VALUES 
                (@vrsta, @podvrsta, @razred, ST_GeomFromText('${wkt}', 4326), @tp, @vrijeme0, @vrijeme1, @tv, @opis, @izvor, @dodao, GETUTCDATE(), @odobrio, ${mozeUcitati ? 'GETUTCDATE()' : 'NULL'}, @zapis, @stanje, @tacke, @tacke0, @min_lat, @max_lat, @min_lng, @max_lng, @broj)
            `;
            await request.query(query);
        }

        invalidateThemeSearchCaches(temaId);

        // Update user counter for stavki
        await pool.request()
            .input('userId', sql.Int, userId)
            .input('count', sql.Int, rows.length)
            .query('UPDATE korisnik SET brojac_stavki = ISNULL(brojac_stavki, 0) + @count WHERE id = @userId');

        res.json({ success: true, message: message });

    } catch (err) {
        console.error('Error in teme insert:', err);
        res.status(500).json({ error: 'Грешка при упису података: ' + err.message });
    }
});

// PUT /api/urednik/stavke/:tabela/:id (Update theme record)
app.put('/api/urednik/stavke/:tabela/:id', async (req, res) => {
    try {
        const perms = await requireUrednikAccess(req, res);
        if (!perms) return;

        const { tabela, id } = req.params;
        const { vrsta, podvrsta, razred, prostorno, vremenski, vrijeme0, vrijeme1, opis, izvor, zapis } = req.body;
        const userId = req.session.user.id;

        if (!/^\d+$/.test(tabela) || !/^\d+$/.test(id)) {
            return res.status(400).json({ error: "Invalid parameters" });
        }

        if (!perms.canModerateTema(tabela)) {
            return res.status(403).json({ error: 'Немате дозволу за ову тему' });
        }

        const tableName = `Table_${tabela}`;
        const pool = await poolPromise;

        // Logic for tp and tv
        const tp = prostorno === '1' || prostorno === 'одређено' ? '1' : '0';
        const tv = vremenski === '1' || vremenski === 'одређено' ? '1' : '0';

        let v0 = normalizeHistoricalTimestamp(vrijeme0, false);
        let v1 = normalizeHistoricalTimestamp(vrijeme1, false) || v0;
        if (isHistoricalEndBeforeStart(v0, v1)) {
            return res.status(400).json({ error: 'Вријеме краја мора бити послије почетка!' });
        }

        // Recompute bbox if geometry/tacke is updated or if existing bbox is NULL
        let updatedTacke = null;
        let updatedTacke0 = null;
        let bbox = null;

        if (req.body.geometry && req.body.geometry.coordinates) {
            const gType = String(req.body.geometry.type || 'Point').toUpperCase();
            updatedTacke0 = gType === 'POINT' ? 'Point' : (gType === 'LINESTRING' ? 'LineString' : 'Polygon');
            updatedTacke = JSON.stringify(req.body.geometry.coordinates);
            bbox = computeBboxFromCoords(req.body.geometry.coordinates);
        } else if (req.body.tacke) {
            updatedTacke = typeof req.body.tacke === 'string' ? req.body.tacke : JSON.stringify(req.body.tacke);
            updatedTacke0 = req.body.tacke0 || null;
            bbox = computeBboxFromTacke(updatedTacke);
        } else {
            const existingRow = await pool.request()
                .input('id', sql.Int, id)
                .query(`SELECT tacke, min_lat FROM ${tableName} WHERE ID = @id`);
            if (existingRow.recordset.length > 0 && existingRow.recordset[0].min_lat === null && existingRow.recordset[0].tacke) {
                bbox = computeBboxFromTacke(existingRow.recordset[0].tacke);
            }
        }

        const updateReq = pool.request()
            .input('vrsta', sql.NVarChar, vrsta || null)
            .input('podvrsta', sql.NVarChar, podvrsta || null)
            .input('razred', sql.NVarChar, razred || null)
            .input('tp', sql.NVarChar, tp)
            .input('v0', sql.DateTime2, v0)
            .input('v1', sql.DateTime2, v1)
            .input('tv', sql.NVarChar, tv)
            .input('opis', sql.NVarChar, opis)
            .input('izvor', sql.NVarChar, izvor || null)
            .input('zapis', sql.Int, zapis ? parseInt(zapis) : null)
            .input('userId', sql.Int, userId)
            .input('id', sql.Int, id);

        let extraSet = '';
        if (updatedTacke !== null) {
            updateReq.input('tacke', sql.NVarChar, updatedTacke);
            extraSet += ', tacke = @tacke';
            if (updatedTacke0) {
                updateReq.input('tacke0', sql.NVarChar, updatedTacke0);
                extraSet += ', tacke0 = @tacke0';
            }
        }
        if (bbox) {
            updateReq.input('min_lat', sql.Float, bbox.min_lat);
            updateReq.input('max_lat', sql.Float, bbox.max_lat);
            updateReq.input('min_lng', sql.Float, bbox.min_lng);
            updateReq.input('max_lng', sql.Float, bbox.max_lng);
            extraSet += ', min_lat = @min_lat, max_lat = @max_lat, min_lng = @min_lng, max_lng = @max_lng';
        }
        if (req.body.broj !== undefined && req.body.broj !== null && String(req.body.broj).trim() !== '') {
            updateReq.input('broj', sql.Int, parsePositiveBroj(req.body.broj));
            extraSet += ', broj = @broj';
        }

        await updateReq.query(`
                UPDATE ${tableName}
                SET vrsta = @vrsta, podvrsta = @podvrsta, razred = @razred,
                    tp = @tp, vrijeme0 = @v0, vrijeme1 = @v1, tv = @tv,
                    opis = @opis, izvor = @izvor, zapis = @zapis,
                    izmjenio = @userId, izmjenio_vrijeme = GETUTCDATE()${extraSet}
                WHERE ID = @id
            `);

        invalidateThemeSearchCaches(tabela);

        res.json({ success: true, message: 'Подаци успјешно измијењени' });
    } catch (err) {
        console.error('Error updating record:', err);
        res.status(500).json({ error: 'Грешка при измјени података' });
    }
});

// DELETE /api/urednik/stavke/:tabela/:id (Delete theme record)
app.delete('/api/urednik/stavke/:tabela/:id', async (req, res) => {
    try {
        const perms = await requireUrednikAccess(req, res);
        if (!perms) return;

        const { tabela, id } = req.params;

        if (!/^\d+$/.test(tabela) || !/^\d+$/.test(id)) {
            return res.status(400).json({ error: "Invalid parameters" });
        }

        if (!perms.canModerateTema(tabela)) {
            return res.status(403).json({ error: 'Немате дозволу за ову тему' });
        }

        const tableName = `Table_${tabela}`;
        const pool = await poolPromise;

        await pool.request()
            .input('id', sql.Int, id)
            .query(`DELETE FROM ${tableName} WHERE ID = @id`);

        invalidateThemeSearchCaches(tabela);

        res.json({ success: true, message: 'Податак успјешно обрисан' });
    } catch (err) {
        console.error('Error deleting record:', err);
        res.status(500).json({ error: 'Грешка при брисању података' });
    }
});
// GET /api/urednik/all-zapisi (List all zapisi for dropdowns)
app.get('/api/urednik/all-zapisi', async (req, res) => {
    try {
        const perms = await requireUrednikAccess(req, res);
        if (!perms) return;
        const pool = await poolPromise;
        const result = await pool.request().query('SELECT id, naziv, tema_id FROM zapisi ORDER BY naziv');
        res.set('Cache-Control', 'no-store');
        res.json({ success: true, results: result.recordset });
    } catch (err) {
        console.error('Error fetching all zapisi:', err);
        res.status(500).json({ error: 'Грешка при учитавању записа' });
    }
});

const handleZapisUpload = (req, res, next) => {
    upload.single('file')(req, res, (err) => {
        if (!err) return next();
        console.error('Multer upload error:', err);
        if (err instanceof multer.MulterError) {
            if (err.code === 'LIMIT_FILE_SIZE') {
                return res.status(400).json({ error: 'Фајл је превелик (максимално 10MB)' });
            }
            return res.status(400).json({ error: 'Грешка при учитавању фајла: ' + err.message });
        }
        if (err.message && err.message.includes('врсте записа')) {
            return res.status(400).json({ error: err.message });
        }
        return res.status(500).json({ error: 'Грешка при чувању фајла на серверу' });
    });
};

app.post('/api/zapisi/upload', uploadLimiter, handleZapisUpload, async (req, res) => {
    try {
        // 1. Authentication check
        if (!req.session.user) {
            if (req.file) fs.unlinkSync(req.file.path);
            return res.status(401).json({ error: 'Морате бити пријављени' });
        }
        // 2. User approval check (cached)
        const pool = await poolPromise;
        const perms = await getUserPermissions(req.session.user.id, pool);
        if (!perms || perms.isBlocked) {
            if (req.file) fs.unlinkSync(req.file.path);
            return res.status(403).json({ error: 'Ваш налог је блокиран' });
        }

        const mozeUcitati = perms.canAutoApproveZapis;
        const stanje = mozeUcitati ? '1' : '0';
        const message = mozeUcitati ? 'подаци су учитани' : 'подаци чекају на одобрење';
        // 3. File presence check
        if (!req.file) {
            return res.status(400).json({ error: 'Фајл није изабран' });
        }
        const { naziv, opis, tema_id, tagovi } = req.body;
        const korisnik_id = req.session.user.id;
        // 4. Required fields validation
        if (!naziv || !tema_id || !opis || !tagovi) {
            fs.unlinkSync(req.file.path);
            return res.status(400).json({ error: 'Сва поља морају бити попуњена' });
        }
        // 4.1 Field length validation
        if (naziv.length > 255) {
            fs.unlinkSync(req.file.path);
            return res.status(400).json({ error: 'Назив може имати највише 255 карактера' });
        }
        if (opis.length > 500) {
            fs.unlinkSync(req.file.path);
            return res.status(400).json({ error: 'Опис може имати највише 500 карактера' });
        }
        if (tagovi.length > 255) {
            fs.unlinkSync(req.file.path);
            return res.status(400).json({ error: 'Тагови могу имати највише 255 карактера' });
        }
        // 4a. Validate tema_id exists
        const temaCheck = await pool.request()
            .input('tema_id', sql.Int, tema_id)
            .query('SELECT id FROM teme WHERE id = @tema_id');
        if (temaCheck.recordset.length === 0) {
            fs.unlinkSync(req.file.path);
            return res.status(400).json({ error: 'Неисправна тема' });
        }
        // 5. File content validation - verify actual file type
        const { fileTypeFromFile } = FileType;
        const fileTypeResult = await fileTypeFromFile(req.file.path);
        const allowedMimeTypes = ['application/pdf', 'image/jpeg', 'image/png'];

        if (!fileTypeResult || !allowedMimeTypes.includes(fileTypeResult.mime)) {
            fs.unlinkSync(req.file.path);
            return res.status(400).json({
                error: 'Дозвољене врсте записа су: PDF, JPG, PNG'
            });
        }
        // 6. Virus scanning with VirusTotal
        const { isInfected, viruses } = await scanFileWithVirusTotal(req.file.path);
        if (isInfected) {
            fs.unlinkSync(req.file.path);
            console.warn(`⚠ Virus detected in upload by user ${korisnik_id}: ${viruses.join(', ')}`);
            return res.status(400).json({
                error: 'Фајл садржи вирус и није могао бити учитан'
            });
        }
        // 7. Save to database
        const result = await pool.request()
            .input('naziv', sql.NVarChar, naziv)
            .input('opis', sql.NVarChar, opis || null)
            .input('tema_id', sql.Int, tema_id)
            .input('korisnik_id', sql.Int, korisnik_id)
            .input('tagovi', sql.NVarChar, tagovi)
            .input('file_path', sql.NVarChar, req.file.path)
            .input('file_type', sql.NVarChar, path.extname(req.file.originalname).substring(1))
            .input('file_size', sql.Int, req.file.size)
            .input('stanje', sql.NVarChar, stanje)
            .input('odobrio', sql.Int, mozeUcitati ? korisnik_id : null)
            .query(`
                INSERT INTO zapisi (naziv, opis, tema_id, korisnik_id, tagovi, file_path, file_type, file_size, stanje, odobrio, odobrio_vrijeme, created_at)
                VALUES (@naziv, @opis, @tema_id, @korisnik_id, @tagovi, @file_path, @file_type, @file_size, @stanje, @odobrio, ${mozeUcitati ? 'CURRENT_TIMESTAMP' : 'NULL'}, CURRENT_TIMESTAMP)
                RETURNING id
            `);

        // Update user counter for zapisi
        await pool.request()
            .input('userId', sql.Int, korisnik_id)
            .query('UPDATE korisnik SET brojac_zapisa = ISNULL(brojac_zapisa, 0) + 1 WHERE id = @userId');

        console.log(`✓ File uploaded by user ${korisnik_id}: ${naziv} (${fileTypeResult.mime}, ${req.file.size} bytes)`);
        res.json({
            success: true,
            message: message,
            id: result.recordset[0].id
        });
    } catch (err) {
        console.error('Error uploading file:', err);
        if (req.file) {
            try { fs.unlinkSync(req.file.path); }
            catch (unlinkErr) { console.error('Error deleting file:', unlinkErr); }
        }

        if (err.message.includes('врсте записа')) {
            res.status(400).json({ error: err.message });
        } else {
            res.status(500).json({ error: 'Грешка при додавању фајла' });
        }
    }
});
// POST /api/zapisi/search
app.post('/api/zapisi/search', async (req, res) => {
    try {
        const { naziv, tema_id, korisnik, opis, tagovi, limit } = req.body;
        const pool = await poolPromise;
        const request = pool.request();
        let query = `
            SELECT z.id, z.naziv, z.opis, t.naziv AS tema, k.korisnik, z.tagovi, z.file_type, z.file_size, z.created_at,
                   (SELECT COUNT(*)::int FROM dogadjaji d WHERE d.zapis = z.id AND d.stanje = '1') AS event_count
            FROM zapisi z
            INNER JOIN teme t ON z.tema_id = t.id
            INNER JOIN korisnik k ON z.korisnik_id = k.id
                `;
        let conditions = [];
        conditions.push("z.stanje = '1'");

        if (naziv && String(naziv).trim()) {
            conditions.push("z.naziv LIKE @naziv");
            request.input('naziv', sql.NVarChar, `%${String(naziv).trim()}%`);
        }
        if (tema_id) {
            conditions.push("z.tema_id = @tema_id");
            request.input('tema_id', sql.Int, tema_id);
        }
        if (korisnik && String(korisnik).trim()) {
            conditions.push("k.korisnik LIKE @korisnik");
            request.input('korisnik', sql.NVarChar, `%${String(korisnik).trim()}%`);
        }
        if (opis && String(opis).trim()) {
            conditions.push("z.opis LIKE @opis");
            request.input('opis', sql.NVarChar, `%${String(opis).trim()}%`);
        }
        if (tagovi && String(tagovi).trim()) {
            conditions.push("z.tagovi LIKE @tagovi");
            request.input('tagovi', sql.NVarChar, `%${String(tagovi).trim()}%`);
        }
        if (conditions.length > 0) {
            query += " WHERE " + conditions.join(" AND ");
        }
        query += " ORDER BY z.created_at DESC";
        const parsedLimit = parseInt(limit, 10);
        if (!isNaN(parsedLimit) && parsedLimit > 0 && parsedLimit <= 100) {
            query += " LIMIT @limit";
            request.input('limit', sql.Int, parsedLimit);
        }
        const result = await request.query(query);
        res.json({
            success: true,
            results: result.recordset.map(row => ({
                id: row.id,
                naziv: row.naziv,
                opis: row.opis,
                tema: row.tema,
                korisnik: row.korisnik,
                tagovi: row.tagovi,
                file_type: row.file_type,
                file_size: row.file_size,
                created_at: row.created_at,
                event_count: parseInt(row.event_count, 10) || 0
            }))
        });
    } catch (err) {
        console.error('Error searching zapisi:', err);
        res.status(500).json({ error: 'Грешка при претрази' });
    }
});
// GET /api/zapisi/:id - Download file
app.get('/api/zapisi/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const pool = await poolPromise;
        const result = await pool.request()
            .input('id', sql.Int, id)
            .query('SELECT * FROM zapisi WHERE id = @id');
        if (result.recordset.length === 0) {
            return res.status(404).json({ error: 'Запис није пронађен' });
        }
        const record = result.recordset[0];

        // Check visibility: only owner can see/download unapproved records
        const perms = req.session.user ? await getUserPermissions(req.session.user.id, pool) : null;
        const isOwner = !!(perms && perms.isOwner);
        if (record.stanje !== '1' && !isOwner) {
            return res.status(403).json({ error: 'Запис још није одобрен' });
        }

        if (!fs.existsSync(record.file_path)) {
            return res.status(404).json({ error: 'Фајл није пронађен' });
        }
        res.download(record.file_path, record.naziv + '.' + record.file_type);
    } catch (err) {
        console.error('Error retrieving file:', err);
        res.status(500).json({ error: 'Грешка при преузимању фајла' });
    }
});

// ============================================
// Dogadjaji (Events) API Routes
// ============================================

// POST /api/dogadjaji/insert
function deriveDogadjajNaslov(opis) {
    const clean = String(opis || '').replace(/\s+/g, ' ').trim();
    if (!clean) return '';
    if (clean.length <= 75) {
        return clean.replace(/\.+$/, '');
    }
    // Try to stop at first real sentence boundary between 15 and 115 chars
    const sentenceRegex = /([.!?])(?:\s+|$)/g;
    let m;
    while ((m = sentenceRegex.exec(clean)) !== null) {
        const endIdx = m.index + 1;
        if (endIdx < 15) continue;
        if (endIdx > 115) break;
        const before = clean.slice(0, m.index).trim();
        // Skip numbers ("1389.") and common abbreviations
        if (/\d$/.test(before)) continue;
        if (/(?:нпр|бр|год|г|в|ст|др|тј|итд|о\.?г|п\.?\s*н\.?\s*е|св|проф|акад)$/i.test(before)) continue;
        return clean.slice(0, endIdx).replace(/\.+$/, '').slice(0, 160);
    }
    // Fall back to clean word boundary around 75 chars
    let cut = clean.slice(0, 75);
    const lastSpace = cut.lastIndexOf(' ');
    if (lastSpace > 25) {
        cut = cut.slice(0, lastSpace);
    }
    return cut.replace(/[,;:.\-–—\s]+$/, '') + '…';
}

let dogadjajiNaslovSchemaReady = false;
async function ensureDogadjajiNaslovSchema() {
    if (dogadjajiNaslovSchemaReady) return;
    try {
        const pool = await poolPromise;
        await pool.query('ALTER TABLE dogadjaji ADD COLUMN IF NOT EXISTS naslov VARCHAR(160)');
        // Backfill existing events that don't have a naslov yet
        const emptyRes = await pool.query("SELECT id, opis FROM dogadjaji WHERE naslov IS NULL OR TRIM(naslov) = ''");
        const rows = emptyRes.recordset || [];
        for (const r of rows) {
            const generated = deriveDogadjajNaslov(r.opis);
            if (!generated) continue;
            await pool.request()
                .input('id', sql.Int, r.id)
                .input('naslov', sql.NVarChar, generated)
                .query('UPDATE dogadjaji SET naslov = @naslov WHERE id = @id');
        }
        if (rows.length > 0) {
            console.log(`✓ Backfilled dogadjaji.naslov for ${rows.length} existing row(s).`);
        }
        dogadjajiNaslovSchemaReady = true;
    } catch (err) {
        console.error('Error ensuring dogadjaji.naslov schema:', err.message);
    }
}

app.post('/api/dogadjaji/insert', async (req, res) => {
    try {
        // 1. Authentication check
        if (!req.session.user) {
            return res.status(401).json({ error: 'Морате бити пријављени' });
        }

        const { naslov, opis, pocetak, kraj, izvor, zapis, koordinate, vremenski } = req.body;
        const korisnik_id = req.session.user.id;

        console.log('=== DOGADJAJI INSERT REQUEST ===');
        console.log('User ID:', korisnik_id);
        console.log('Request body:', JSON.stringify(req.body, null, 2));

        // 1.5 Check cached user permissions (owner, global auto-approve, or any per-theme auto-approve/editor)
        await ensureDogadjajiNaslovSchema();
        const pool = await poolPromise;
        const perms = await getUserPermissions(korisnik_id, pool);
        if (!perms || perms.isBlocked) {
            return res.status(403).json({ error: 'Ваш налог је блокиран' });
        }

        const mozeUcitati = perms.canAutoApproveDogadjaj;
        const stanje = mozeUcitati ? '1' : '0';
        const message = mozeUcitati ? 'подаци су учитани' : 'подаци чекају на одобрење';

        console.log('Permission status:', mozeUcitati ? 'can upload' : 'proposing only');

        // 2. Required fields validation
        if (!opis || !pocetak || !izvor) {
            console.log('Validation failed: missing required fields');
            return res.status(400).json({ error: 'Сва обавезна поља морају бити попуњена' });
        }

        // 3. Validate opis length (min 10 chars)
        if (opis.trim().length < 10) {
            console.log('Validation failed: opis too short');
            return res.status(400).json({ error: 'Опис мора имати најмање 10 карактера' });
        }

        // 4. Validate opis length (max 500 chars)
        if (opis.length > 500) {
            console.log('Validation failed: opis too long');
            return res.status(400).json({ error: 'Опис може имати највише 500 карактера' });
        }

        // 4.5 Validate izvor length (max 500 chars)
        if (izvor.length > 500) {
            console.log('Validation failed: izvor too long');
            return res.status(400).json({ error: 'Извор може имати највише 500 карактера' });
        }

        // 4.6 Validate optional zapis ID
        let parsedZapis = null;
        if (zapis !== undefined && zapis !== null && String(zapis).trim() !== '') {
            const trimmedZapis = String(zapis).trim();
            if (!/^\d+$/.test(trimmedZapis)) {
                return res.status(400).json({ error: 'Неисправан ID записа' });
            }
            parsedZapis = parseInt(trimmedZapis, 10);
            if (isNaN(parsedZapis) || parsedZapis <= 0) {
                return res.status(400).json({ error: 'Неисправан ID записа' });
            }
        }

        // Pool already declared above for permission check
        const request = pool.request();

        // 5. Normalize historical datetime (AD or BC) for PostgreSQL TIMESTAMP WITH TIME ZONE
        const pocetakFormatted = normalizeHistoricalTimestamp(pocetak, false);
        const krajFormatted = normalizeHistoricalTimestamp(kraj, false);
        if (isHistoricalEndBeforeStart(pocetakFormatted, krajFormatted)) {
            return res.status(400).json({ error: 'Вријеме краја мора бити послије почетка!' });
        }

        // 6. Insert into database
        const finalNaslov = (naslov && String(naslov).trim())
            ? String(naslov).trim().slice(0, 160)
            : deriveDogadjajNaslov(opis);
        request.input('naslov', sql.NVarChar, finalNaslov);
        request.input('opis', sql.NVarChar, opis);
        request.input('pocetak', sql.DateTime2, pocetakFormatted);
        request.input('kraj', sql.DateTime2, krajFormatted);
        request.input('izvor', sql.NVarChar, izvor);
        request.input('korisnik_id', sql.Int, korisnik_id);
        request.input('zapis', sql.Int, parsedZapis);
        request.input('koordinate', sql.NVarChar, koordinate || null);
        request.input('stanje', sql.NVarChar, stanje);
        request.input('odobrio', sql.Int, mozeUcitati ? korisnik_id : null);

        console.log('Executing SQL insert...');
        await request.query(`
            INSERT INTO dogadjaji(naslov, opis, pocetak, kraj, izvor, korisnik_id, zapis, koordinate, stanje, odobrio, odobrio_vrijeme, unos)
            VALUES(@naslov, @opis, @pocetak, @kraj, @izvor, @korisnik_id, @zapis, @koordinate, @stanje, @odobrio, ${mozeUcitati ? 'GETUTCDATE()' : 'NULL'}, GETUTCDATE())
                    `);
        // Update user counter for dogadjaji
        await pool.request()
            .input('userId', sql.Int, korisnik_id)
            .query('UPDATE korisnik SET brojac_dogadjaja = ISNULL(brojac_dogadjaja, 0) + 1 WHERE id = @userId');

        console.log(`✓ Event created by user ${korisnik_id}: ${opis.substring(0, 50)}...`);
        res.json({
            success: true,
            message: message
        });

    } catch (err) {
        console.error('=== ERROR INSERTING DOGADJAJ ===');
        console.error('Error message:', err.message);
        console.error('Error code:', err.code);
        console.error('Error number:', err.number);
        console.error('Full error:', err);
        res.status(500).json({ error: 'Грешка при додавању догађаја' });
    }
});

// POST /api/dogadjaji/search
app.post('/api/dogadjaji/search', async (req, res) => {
    try {
        const { id, opis, pocetak, kraj, izvor, prostorno, vremenski, limit, mjesec, sort } = req.body;
        await ensureDogadjajiNaslovSchema();
        const pool = await poolPromise;
        const request = pool.request();

        let query = `
            SELECT d.id, d.naslov, d.opis, d.pocetak, d.kraj, d.izvor, d.zapis, z.naziv AS zapis_naziv, d.koordinate, d.unos, k.korisnik
            FROM dogadjaji d
            INNER JOIN korisnik k ON d.korisnik_id = k.id
            LEFT JOIN zapisi z ON d.zapis = z.id
                `;
        let conditions = [];

        // Filter: Only show approved events (stanje = 1)
        conditions.push("d.stanje = '1'");

        // Build WHERE clause based on search criteria
        if (id) {
            conditions.push("d.id = @id");
            request.input('id', sql.Int, id);
        }

        if (opis && String(opis).trim()) {
            conditions.push("(COALESCE(d.naslov, '') LIKE @opis OR d.opis LIKE @opis)");
            request.input('opis', sql.NVarChar, `%${String(opis).trim()}%`);
        }

        if (pocetak) {
            conditions.push("d.pocetak >= @pocetak");
            request.input('pocetak', sql.DateTime2, normalizeHistoricalTimestamp(pocetak, false));
        }

        if (kraj) {
            conditions.push("d.kraj <= @kraj");
            request.input('kraj', sql.DateTime2, normalizeHistoricalTimestamp(kraj, true));
        }

        if (izvor === '1') {
            conditions.push("d.izvor IS NOT NULL AND TRIM(d.izvor) != ''");
        } else if (izvor === '0') {
            conditions.push("(d.izvor IS NULL OR TRIM(d.izvor) = '')");
        } else if (izvor && String(izvor).trim()) {
            conditions.push("d.izvor LIKE @izvor");
            request.input('izvor', sql.NVarChar, `%${String(izvor).trim()}%`);
        }

        const parsedMonth = parseInt(mjesec, 10);
        if (Number.isInteger(parsedMonth) && parsedMonth >= 1 && parsedMonth <= 12) {
            conditions.push("EXTRACT(MONTH FROM d.pocetak) = @mjesec");
            request.input('mjesec', sql.Int, parsedMonth);
        }

        // Prostorno filter: check if koordinate field is populated
        if (prostorno === '1') {
            conditions.push("d.koordinate IS NOT NULL AND d.koordinate != ''");
        } else if (prostorno === '0') {
            conditions.push("(d.koordinate IS NULL OR d.koordinate = '')");
        }

        // Vremenski filter: check if kraj differs from pocetak (determined time range)
        if (vremenski === '1') {
            conditions.push("d.kraj != d.pocetak");
        } else if (vremenski === '0') {
            conditions.push("d.kraj = d.pocetak");
        }

        if (conditions.length > 0) {
            query += " WHERE " + conditions.join(" AND ");
        }

        if (sort === 'chrono_asc') {
            query += " ORDER BY d.pocetak ASC NULLS LAST, d.id ASC";
        } else if (sort === 'chrono_desc') {
            query += " ORDER BY d.pocetak DESC NULLS LAST, d.id DESC";
        } else {
            query += " ORDER BY d.id DESC";
        }

        const parsedLimit = parseInt(limit, 10);
        if (!isNaN(parsedLimit) && parsedLimit > 0 && parsedLimit <= 100) {
            query += " LIMIT @limit";
            request.input('limit', sql.Int, parsedLimit);
        }

        const result = await request.query(query);

        // Format dates for display
        const formattedResults = result.recordset.map(row => ({
            id: row.id,
            naslov: row.naslov || deriveDogadjajNaslov(row.opis),
            opis: row.opis,
            pocetak: formatHistoricalDateSr(row.pocetak),
            kraj: formatHistoricalDateSr(row.kraj),
            izvor: row.izvor,
            zapis: row.zapis,
            zapis_naziv: row.zapis_naziv || null,
            koordinate: row.koordinate,
            korisnik: row.korisnik,
            unos: row.unos ? new Date(row.unos).toLocaleString('sr-RS') : ''
        }));

        res.json({
            success: true,
            results: formattedResults
        });

    } catch (err) {
        console.error('Error searching dogadjaji:', err);
        res.status(500).json({ error: 'Грешка при претрази' });
    }
});

// Authentication Routes

// POST /api/login
// GET /api/check-auth
app.get('/api/check-auth', async (req, res) => {
    console.log(`Checking auth for session: ${req.sessionID}`);
    if (req.session.user) {
        console.log(`User found in session: ${req.session.user.id}`);
        let perms = null;
        try {
            // Fetch latest profile picture URL, intro video status, and cached permissions
            const pool = await poolPromise;
            const [result, loadedPerms] = await Promise.all([
                pool.request()
                    .input('id', sql.Int, req.session.user.id)
                    .query('SELECT slika_url, COALESCE(vidio_uvod, FALSE) AS vidio_uvod FROM korisnik WHERE id = @id'),
                getUserPermissions(req.session.user.id, pool)
            ]);
            perms = loadedPerms;

            if (perms && perms.isBlocked) {
                req.session.destroy(() => {});
                return res.status(403).json({ error: 'Ваш налог је блокиран' });
            }

            if (result.recordset.length > 0) {
                req.session.user.slika_url = result.recordset[0].slika_url;
                req.session.user.vidio_uvod = Boolean(result.recordset[0].vidio_uvod);
            }
            const eligibility = await getUserAvatarEligibility(pool, req.session.user.id);
            req.session.user.avatar_ring = eligibility.ringType;
        } catch (err) {
            console.error('Error fetching latest user details in check-auth:', err);
        }

        const isOwner = perms ? perms.isOwner : isOwnerValue(req.session.user.urednik);
        const editorTemaIds = perms ? perms.editorTemaIds : [];
        const canAccessUrednik = perms ? perms.canAccessUrednikTab : isOwner;

        console.log(`✓ Auth check successful for user: ${req.session.user.id}`);
        res.json({
            user: req.session.user,
            is_admin: canAccessUrednik,
            is_owner: isOwner,
            editor_tema_ids: editorTemaIds
        });
    } else {
        if (req.query.optional === '1') {
            return res.json({ authenticated: false, user: null });
        }
        console.log('⚠ Auth check: No user session found');
        res.status(401).json({ error: 'Not authenticated' });
    }
});

// POST /api/user/intro-seen - Mark welcome intro video as seen for current user
app.post('/api/user/intro-seen', async (req, res) => {
    if (!req.session.user) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    try {
        const pool = await poolPromise;
        await pool.request()
            .input('id', sql.Int, req.session.user.id)
            .query('UPDATE korisnik SET vidio_uvod = TRUE WHERE id = @id');
        req.session.user.vidio_uvod = true;
        res.json({ success: true });
    } catch (err) {
        console.error('Error marking intro video as seen:', err);
        res.status(500).json({ error: 'Database error' });
    }
});

// ============================================================================
// Moja karta (Personal Maps & Custom Home View)
// ============================================================================
let korisnikMojaKartaInitialized = false;
async function ensureKorisnikMojaKartaTable(pool) {
    if (korisnikMojaKartaInitialized) return;
    await pool.request().query(`
        CREATE TABLE IF NOT EXISTS korisnik_moja_karta (
            korisnik_id INTEGER PRIMARY KEY REFERENCES korisnik(id) ON DELETE CASCADE,
            home_view JSONB NOT NULL DEFAULT '{}'::jsonb,
            maps JSONB NOT NULL DEFAULT '[]'::jsonb,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `);
    korisnikMojaKartaInitialized = true;
}

const VALID_MY_MAPS_BASEMAPS = new Set(['teren', 'teren_clean', 'satelit', 'outdoors', 'dark', 'light']);
const VALID_MY_MAPS_GEOM_TYPES = new Set(['Point', 'LineString', 'MultiLineString', 'Polygon', 'MultiPolygon']);
const VALID_HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

async function getUserMyMapsQuota(pool, userId) {
    const [eligibility, perms] = await Promise.all([
        getUserAvatarEligibility(pool, userId),
        getUserPermissions(userId, pool)
    ]);
    const isEditorOrOwner = Boolean(perms && (perms.isOwner || (Array.isArray(perms.editorTemaIds) && perms.editorTemaIds.length > 0)));
    const tier = isEditorOrOwner ? 3 : (eligibility.unlockedTier || 0);

    if (tier >= 3) {
        return { tier: 3, label: 'Задужбинар / Уредник', maxItems: 2000, maxMaps: 60, maxBytes: 5 * 1024 * 1024 };
    }
    if (tier === 2) {
        return { tier: 2, label: 'Добротвор', maxItems: 1000, maxMaps: 40, maxBytes: Math.round(2.5 * 1024 * 1024) };
    }
    if (tier === 1) {
        return { tier: 1, label: 'Пријатељ карте', maxItems: 400, maxMaps: 25, maxBytes: 1 * 1024 * 1024 };
    }
    return { tier: 0, label: 'Основни налог', maxItems: 200, maxMaps: 15, maxBytes: 500 * 1024 };
}

function isValidCoordPair(pair) {
    return Array.isArray(pair) && pair.length >= 2 &&
        Number.isFinite(Number(pair[0])) && Number.isFinite(Number(pair[1])) &&
        Number(pair[0]) >= -180 && Number(pair[0]) <= 180 &&
        Number(pair[1]) >= -90 && Number(pair[1]) <= 90;
}

function sanitizeGeometryCoords(type, coords) {
    if (!Array.isArray(coords)) return null;
    const roundCoord = (p) => [Math.round(Number(p[0]) * 1e6) / 1e6, Math.round(Number(p[1]) * 1e6) / 1e6];
    if (type === 'Point') {
        return isValidCoordPair(coords) ? roundCoord(coords) : null;
    }
    if (type === 'LineString') {
        if (coords.length < 2) return null;
        const out = [];
        for (const p of coords) {
            if (!isValidCoordPair(p)) return null;
            out.push(roundCoord(p));
        }
        return out;
    }
    if (type === 'MultiLineString' || type === 'Polygon') {
        if (coords.length < 1) return null;
        const out = [];
        for (const ring of coords) {
            if (!Array.isArray(ring) || ring.length < (type === 'Polygon' ? 3 : 2)) return null;
            const cleanRing = [];
            for (const p of ring) {
                if (!isValidCoordPair(p)) return null;
                cleanRing.push(roundCoord(p));
            }
            out.push(cleanRing);
        }
        return out;
    }
    if (type === 'MultiPolygon') {
        if (coords.length < 1) return null;
        const out = [];
        for (const poly of coords) {
            const cleanPoly = sanitizeGeometryCoords('Polygon', poly);
            if (!cleanPoly) return null;
            out.push(cleanPoly);
        }
        return out;
    }
    return null;
}

function sanitizeHomeView(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out = {};
    if (typeof raw.enabled === 'boolean') out.enabled = raw.enabled;
    const lat = Number(raw.lat);
    const lng = Number(raw.lng);
    const zoom = Number(raw.zoom);
    if (Number.isFinite(lat) && lat >= -85 && lat <= 85) out.lat = Math.round(lat * 1e6) / 1e6;
    if (Number.isFinite(lng) && lng >= -180 && lng <= 180) out.lng = Math.round(lng * 1e6) / 1e6;
    if (Number.isFinite(zoom) && zoom >= 1 && zoom <= 18) out.zoom = Math.round(zoom * 10) / 10;
    if (typeof raw.basemap === 'string' && VALID_MY_MAPS_BASEMAPS.has(raw.basemap)) {
        out.basemap = raw.basemap;
    }
    if (typeof raw.layersVisible === 'boolean') out.layersVisible = raw.layersVisible;
    if (raw.autoOpenMapId === null || raw.autoOpenMapId === '') {
        out.autoOpenMapId = null;
    } else if (typeof raw.autoOpenMapId === 'string') {
        out.autoOpenMapId = raw.autoOpenMapId.trim().slice(0, 64) || null;
    }
    return out;
}

function sanitizeMyMaps(rawMaps, quota) {
    if (!Array.isArray(rawMaps)) {
        return { error: 'Неисправан формат личних карата.' };
    }
    if (rawMaps.length > quota.maxMaps) {
        return { error: `Достигнут је максималан број личних карата (${quota.maxMaps}) за ваш статус.` };
    }
    let totalItems = 0;
    const sanitizedMaps = [];
    const seenMapIds = new Set();

    for (let i = 0; i < rawMaps.length; i++) {
        const m = rawMaps[i];
        if (!m || typeof m !== 'object') continue;
        let mapId = typeof m.id === 'string' ? m.id.trim().slice(0, 64) : '';
        if (!mapId || seenMapIds.has(mapId)) {
            mapId = 'map_' + Date.now() + '_' + i;
        }
        seenMapIds.add(mapId);

        const name = typeof m.name === 'string' ? m.name.trim().slice(0, 80) : '';
        if (!name) {
            return { error: 'Свака лична карта мора имати назив.' };
        }
        const template = typeof m.template === 'string' ? m.template.trim().slice(0, 32) : 'custom';
        const color = (typeof m.color === 'string' && VALID_HEX_COLOR_RE.test(m.color)) ? m.color : '#e67e22';
        const view = (m.view && typeof m.view === 'object') ? sanitizeHomeView(m.view) : null;

        const rawFeatures = Array.isArray(m.features) ? m.features : [];
        const cleanFeatures = [];
        for (let j = 0; j < rawFeatures.length; j++) {
            const f = rawFeatures[j];
            if (!f || typeof f !== 'object' || !f.geometry || typeof f.geometry !== 'object') continue;
            const gType = f.geometry.type;
            if (!VALID_MY_MAPS_GEOM_TYPES.has(gType)) continue;
            const cleanCoords = sanitizeGeometryCoords(gType, f.geometry.coordinates);
            if (!cleanCoords) continue;

            totalItems++;
            if (totalItems > quota.maxItems) {
                return { error: `Прекорачен је лимит од ${quota.maxItems} ставки за ваш статус (${quota.label}).` };
            }

            const p = (f.properties && typeof f.properties === 'object') ? f.properties : {};
            const featId = (typeof p.id === 'string' && p.id.trim()) ? p.id.trim().slice(0, 64) : ('f_' + Date.now() + '_' + i + '_' + j);
            const title = typeof p.title === 'string' ? p.title.trim().slice(0, 120) : '';
            const description = typeof p.description === 'string' ? p.description.trim().slice(0, 2000) : '';
            const datum0 = typeof p.datum0 === 'string' ? p.datum0.trim().slice(0, 40) : '';
            const datum1 = typeof p.datum1 === 'string' ? p.datum1.trim().slice(0, 40) : '';
            const fColor = (typeof p.color === 'string' && VALID_HEX_COLOR_RE.test(p.color)) ? p.color : color;
            const icon = (typeof p.icon === 'string' && /^[a-z0-9-]{1,40}$/i.test(p.icon.trim())) ? p.icon.trim() : 'geo-alt-fill';

            cleanFeatures.push({
                type: 'Feature',
                geometry: { type: gType, coordinates: cleanCoords },
                properties: { id: featId, title, description, datum0, datum1, color: fColor, icon }
            });
        }

        sanitizedMaps.push({
            id: mapId,
            name,
            template,
            color,
            view: view && Object.keys(view).length > 0 ? view : null,
            features: cleanFeatures
        });
    }

    const byteSize = Buffer.byteLength(JSON.stringify(sanitizedMaps), 'utf8');
    if (byteSize > quota.maxBytes) {
        const kbLimit = Math.round(quota.maxBytes / 1024);
        return { error: `Укупна величина података прелази лимит од ${kbLimit} KB за ваш статус (${quota.label}).` };
    }

    return { maps: sanitizedMaps, totalItems, byteSize };
}

// GET /api/user/my-maps
app.get('/api/user/my-maps', async (req, res) => {
    if (!req.session.user) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    try {
        const pool = await poolPromise;
        await ensureKorisnikMojaKartaTable(pool);
        const userId = req.session.user.id;

        const [rowRes, quota] = await Promise.all([
            pool.request()
                .input('uid', sql.Int, userId)
                .query('SELECT home_view, maps, updated_at FROM korisnik_moja_karta WHERE korisnik_id = @uid'),
            getUserMyMapsQuota(pool, userId)
        ]);

        const row = rowRes.recordset && rowRes.recordset[0];
        const homeView = (row && row.home_view && typeof row.home_view === 'object') ? row.home_view : {};
        const maps = (row && Array.isArray(row.maps)) ? row.maps : [];

        res.set('Cache-Control', 'no-store');
        res.json({ home_view: homeView, maps, quota });
    } catch (err) {
        console.error('Error fetching user my-maps:', err);
        res.status(500).json({ error: 'Грешка при учитавању личних карата.' });
    }
});

// PUT /api/user/my-maps
app.put('/api/user/my-maps', async (req, res) => {
    if (!req.session.user) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    try {
        const pool = await poolPromise;
        await ensureKorisnikMojaKartaTable(pool);
        const userId = req.session.user.id;
        const quota = await getUserMyMapsQuota(pool, userId);

        const existingRes = await pool.request()
            .input('uid', sql.Int, userId)
            .query('SELECT home_view, maps FROM korisnik_moja_karta WHERE korisnik_id = @uid');
        const existing = (existingRes.recordset && existingRes.recordset[0]) || { home_view: {}, maps: [] };

        let nextHomeView = (existing.home_view && typeof existing.home_view === 'object') ? existing.home_view : {};
        let nextMaps = Array.isArray(existing.maps) ? existing.maps : [];

        if (req.body && Object.prototype.hasOwnProperty.call(req.body, 'home_view')) {
            nextHomeView = sanitizeHomeView(req.body.home_view);
        }
        if (req.body && Object.prototype.hasOwnProperty.call(req.body, 'maps')) {
            const check = sanitizeMyMaps(req.body.maps, quota);
            if (check.error) {
                return res.status(400).json({ error: check.error, quota });
            }
            nextMaps = check.maps;
        }

        // If autoOpenMapId points to a deleted map, clear it
        if (nextHomeView.autoOpenMapId && !nextMaps.some(m => m.id === nextHomeView.autoOpenMapId)) {
            nextHomeView.autoOpenMapId = null;
        }

        await pool.request()
            .input('uid', sql.Int, userId)
            .input('homeView', sql.NVarChar, JSON.stringify(nextHomeView))
            .input('maps', sql.NVarChar, JSON.stringify(nextMaps))
            .query(`
                INSERT INTO korisnik_moja_karta (korisnik_id, home_view, maps, updated_at)
                VALUES (@uid, CAST(@homeView AS JSONB), CAST(@maps AS JSONB), NOW())
                ON CONFLICT (korisnik_id)
                DO UPDATE SET
                    home_view = EXCLUDED.home_view,
                    maps = EXCLUDED.maps,
                    updated_at = NOW()
            `);

        res.json({ success: true, home_view: nextHomeView, maps: nextMaps, quota });
    } catch (err) {
        console.error('Error saving user my-maps:', err);
        res.status(500).json({ error: 'Грешка при чувању личних карата.' });
    }
});

// DELETE /api/user/my-maps/home-view
app.delete('/api/user/my-maps/home-view', async (req, res) => {
    if (!req.session.user) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    try {
        const pool = await poolPromise;
        await ensureKorisnikMojaKartaTable(pool);
        await pool.request()
            .input('uid', sql.Int, req.session.user.id)
            .query(`
                UPDATE korisnik_moja_karta
                SET home_view = '{}'::jsonb, updated_at = NOW()
                WHERE korisnik_id = @uid
            `);
        res.json({ success: true, home_view: {} });
    } catch (err) {
        console.error('Error resetting user home view:', err);
        res.status(500).json({ error: 'Грешка при враћању почетног приказа.' });
    }
});

// GET /api/user-info - Get detailed user information
app.get('/api/user-info', async (req, res) => {
    if (!req.session.user) {
        return res.status(401).json({ error: 'Not authenticated' });
    }

    try {
        const pool = await poolPromise;
        const userId = req.session.user.id;
        const previousVisit = req.session.user.previousVisit || '1970-01-01';

        // 1. Fetch user profile
        const userResult = await pool.request()
            .input('id', sql.Int, userId)
            .query("SELECT id, ime, prezime, korisnik, eposta, slika_url, pristup0, pristup1, brojac_pristupa, obavjestenja, COALESCE(obavjestenja_misljenja, 1) AS obavjestenja_misljenja, COALESCE(obavjestenja_nalazi, 1) AS obavjestenja_nalazi, COALESCE(kanal_obavjestenja, 'email') AS kanal_obavjestenja FROM korisnik WHERE id = @id");

        if (userResult.recordset.length === 0) {
            return res.status(404).json({ error: 'User not found' });
        }

        const user = userResult.recordset[0];

        // 2. Fetch User-Specific Total Stats (from counters)
        const statsResult = await pool.request()
            .input('id', sql.Int, userId)
            .query('SELECT brojac_stavki, brojac_zapisa, brojac_dogadjaja FROM korisnik WHERE id = @id');

        const userStats = statsResult.recordset[0] || { brojac_stavki: 0, brojac_zapisa: 0, brojac_dogadjaja: 0 };

        // 3. Fetch Site-Wide "Since Last Visit" Stats (timestamp based)
        // a. Zapisi
        const zapisiSince = await pool.request()
            .input('prevVisit', sql.DateTime2, previousVisit)
            .query("SELECT COUNT(*) as count FROM zapisi WHERE created_at > @prevVisit AND stanje IN('0', '1')");

        // b. Dogadjaji
        const dogadjajiSince = await pool.request()
            .input('prevVisit', sql.DateTime2, previousVisit)
            .query("SELECT COUNT(*) as count FROM dogadjaji WHERE unos > @prevVisit AND stanje IN('0', '1')");

        // c. Novosti
        const novostiSince = await pool.request()
            .input('prevVisit', sql.DateTime2, previousVisit)
            .query("SELECT COUNT(*) as count FROM novosti WHERE vrijeme > @prevVisit");

        // d. Stavki (Site-wide across all Table_X)
        const themesResult = await pool.request().query('SELECT id FROM teme');
        let sinceLastStavki = 0;

        for (const theme of themesResult.recordset) {
            const tableName = `Table_${theme.id}`;
            try {
                const stavkiSince = await pool.request()
                    .input('prevVisit', sql.DateTime2, previousVisit)
                    .query(`SELECT COUNT(*) as count FROM ${tableName} WHERE dodao_vrijeme > @prevVisit AND stanje IN('0', '1')`);
                sinceLastStavki += parseInt(stavkiSince.recordset[0].count, 10) || 0;
            } catch (err) {
                // Table might not exist
            }
        }

        const currentTotal = {
            stavki: userStats.brojac_stavki || 0,
            zapisi: userStats.brojac_zapisa || 0,
            dogadjaji: userStats.brojac_dogadjaja || 0
        };

        const sinceLast = {
            stavki: parseInt(sinceLastStavki, 10) || 0,
            zapisi: parseInt(zapisiSince.recordset[0].count, 10) || 0,
            dogadjaji: parseInt(dogadjajiSince.recordset[0].count, 10) || 0,
            novosti: parseInt(novostiSince.recordset[0].count, 10) || 0,
            teme: 0 // No specific tracking for new themes yet
        };

        const pushDevicesCount = await getUserPushSubscriptionCount(pool, userId);
        const avatarEligibility = await getUserAvatarEligibility(pool, userId);

        res.json({
            user: {
                id: user.id,
                ime: user.ime,
                prezime: user.prezime,
                username: user.korisnik,
                email: user.eposta,
                slika_url: user.slika_url,
                pristup0: user.pristup0,
                pristup1: user.pristup1,
                brojac_pristupa: user.brojac_pristupa,
                obavjestenja: user.obavjestenja,
                obavjestenja_misljenja: user.obavjestenja_misljenja,
                obavjestenja_nalazi: user.obavjestenja_nalazi,
                kanal_obavjestenja: normalizeNotificationChannel(user.kanal_obavjestenja),
                push_devices_count: pushDevicesCount,
                points: avatarEligibility.points,
                nivo_podrske: avatarEligibility.nivo_podrske,
                unlocked_tier: avatarEligibility.unlockedTier,
                avatar_ring: avatarEligibility.ringType,
                avatar_gold_ring: avatarEligibility.ringType === 'gold'
            },
            stats: {
                total: currentTotal,
                sinceLast: sinceLast
            }
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// POST /api/user/check-username - Check if username is available (case-insensitive & trimmed)
app.post('/api/user/check-username', async (req, res) => {
    const cleanUsername = String(req.body && req.body.username || '').trim();

    if (!cleanUsername) {
        return res.status(400).json({ error: 'Username is required' });
    }

    try {
        const pool = await poolPromise;
        // Check if username exists (ignoring leading/trailing spaces and letter case)
        let query = 'SELECT id FROM korisnik WHERE LOWER(TRIM(korisnik)) = LOWER(@username)';

        const request = pool.request()
            .input('username', sql.NVarChar, cleanUsername);

        if (req.session.user) {
            query += ' AND id != @id';
            request.input('id', sql.Int, req.session.user.id);
        }

        const result = await request.query(query);

        res.json({ available: result.recordset.length === 0 });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// POST /api/user/check-email - Check if email is available
app.post('/api/user/check-email', async (req, res) => {
    const { email } = req.body;

    if (!email) {
        return res.status(400).json({ error: 'Email is required' });
    }

    try {
        const pool = await poolPromise;
        // Check if email exists, excluding current user if logged in
        let query = 'SELECT id FROM korisnik WHERE eposta = @email';

        const request = pool.request()
            .input('email', sql.NVarChar, email);

        if (req.session.user) {
            query += ' AND id != @id';
            request.input('id', sql.Int, req.session.user.id);
        }

        const result = await request.query(query);

        res.json({ available: result.recordset.length === 0 });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// PUT /api/user/update - Update user profile
app.put('/api/user/update', async (req, res) => {
    if (!req.session.user) {
        return res.status(401).json({ error: 'Not authenticated' });
    }

    const { ime, prezime, korisnik, eposta, slika_url, lozinka, nova_lozinka, obavjestenja, obavjestenja_misljenja, obavjestenja_nalazi, kanal_obavjestenja } = req.body;

    // Validate mandatory fields
    if (!eposta || !lozinka) {
        return res.status(400).json({ error: 'лозинка/е-пошта су обавезни' });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(eposta)) {
        return res.status(400).json({ error: 'неисправна е-пошта' });
    }

    try {
        const pool = await poolPromise;

        // Get current user data and verify password
        const userResult = await pool.request()
            .input('id', sql.Int, req.session.user.id)
            .query('SELECT * FROM korisnik WHERE id = @id');

        if (userResult.recordset.length === 0) {
            return res.status(404).json({ error: 'User not found' });
        }

        const currentUser = userResult.recordset[0];

        // Verify current password
        const passwordMatch = await bcrypt.compare(lozinka, currentUser.lozinka);
        if (!passwordMatch) {
            return res.status(401).json({ error: 'Неисправна лозинка' });
        }

        // Prepare update query
        let updateFields = [];
        const request = pool.request();
        request.input('id', sql.Int, req.session.user.id);

        if (ime !== null && ime !== undefined) {
            updateFields.push('ime = @ime');
            request.input('ime', sql.NVarChar, ime || null);
        }

        if (prezime !== null && prezime !== undefined) {
            updateFields.push('prezime = @prezime');
            request.input('prezime', sql.NVarChar, prezime || null);
        }

        if (korisnik !== null && korisnik !== undefined) {
            const cleanKorisnik = String(korisnik).trim();
            if (cleanKorisnik) {
                // Check if username is already taken by another user (trimmed & case-insensitive)
                const usernameCheck = await pool.request()
                    .input('korisnik', sql.NVarChar, cleanKorisnik)
                    .input('id', sql.Int, req.session.user.id)
                    .query('SELECT id FROM korisnik WHERE LOWER(TRIM(korisnik)) = LOWER(@korisnik) AND id != @id');

                if (usernameCheck.recordset.length > 0) {
                    return res.status(409).json({ error: 'Корисничко име је већ у употреби' });
                }
            }

            updateFields.push('korisnik = @korisnik');
            request.input('korisnik', sql.NVarChar, cleanKorisnik || null);
        }

        if (eposta) {
            // Check if email is already taken by another user
            const emailCheck = await pool.request()
                .input('eposta', sql.NVarChar, eposta)
                .input('id', sql.Int, req.session.user.id)
                .query('SELECT id FROM korisnik WHERE eposta = @eposta AND id != @id');

            if (emailCheck.recordset.length > 0) {
                return res.status(409).json({ error: 'Адреса е-поште се већ користи' });
            }

            updateFields.push('eposta = @eposta');
            request.input('eposta', sql.NVarChar, eposta);
        }

        if (slika_url !== null && slika_url !== undefined) {
            let trimmedSlika = String(slika_url || '').trim();
            if (trimmedSlika.startsWith('/slike/avatari/kolekcija/')) {
                trimmedSlika = trimmedSlika.replace(/\.png$/i, '.webp');
                const catalog = loadAvatarCollectionCatalog();
                const validItem = catalog.avatars.find(a => a.url === trimmedSlika);
                if (!validItem) {
                    return res.status(400).json({ error: 'Изабрани аватар не постоји у колекцији' });
                }
                const eligibility = await getUserAvatarEligibility(pool, req.session.user.id);
                if (eligibility.unlockedTier < 1) {
                    return res.status(403).json({
                        error: `Овај аватар се откључава са ${AVATAR_TIER1_POINTS} бодова сарадника или подршком пројекту`
                    });
                }
            }
            updateFields.push('slika_url = @slika_url');
            request.input('slika_url', sql.NVarChar, trimmedSlika || null);
        }

        // Handle new password if provided
        if (nova_lozinka) {
            const hashedPassword = await bcrypt.hash(nova_lozinka, 10);
            updateFields.push('lozinka = @nova_lozinka');
            request.input('nova_lozinka', sql.NVarChar, hashedPassword);
        }

        if (obavjestenja !== null && obavjestenja !== undefined) {
            updateFields.push('obavjestenja = @obavjestenja');
            request.input('obavjestenja', sql.Int, obavjestenja ? 1 : 0);
        }

        if (obavjestenja_misljenja !== null && obavjestenja_misljenja !== undefined) {
            updateFields.push('obavjestenja_misljenja = @obavjestenja_misljenja');
            request.input('obavjestenja_misljenja', sql.Int, obavjestenja_misljenja ? 1 : 0);
        }

        if (obavjestenja_nalazi !== null && obavjestenja_nalazi !== undefined) {
            updateFields.push('obavjestenja_nalazi = @obavjestenja_nalazi');
            request.input('obavjestenja_nalazi', sql.Int, obavjestenja_nalazi ? 1 : 0);
        }

        if (kanal_obavjestenja !== null && kanal_obavjestenja !== undefined) {
            updateFields.push('kanal_obavjestenja = @kanal_obavjestenja');
            request.input('kanal_obavjestenja', sql.NVarChar, normalizeNotificationChannel(kanal_obavjestenja));
        }

        // Execute update if there are fields to update
        if (updateFields.length > 0) {
            const updateQuery = `UPDATE korisnik SET ${updateFields.join(', ')} WHERE id = @id`;
            await request.query(updateQuery);
        }

        // Update session if email, username, or profile picture changed
        if (eposta) {
            req.session.user.email = eposta;
        }
        if (korisnik) {
            req.session.user.username = korisnik;
        }
        if (slika_url !== null && slika_url !== undefined) {
            req.session.user.slika_url = slika_url || null;
        }

        res.json({ success: true, message: 'Подаци су успјешно ажурирани' });

    } catch (err) {
        console.error('Error updating user profile:');
        console.error('Error message:', err.message);
        console.error('Error stack:', err.stack);
        console.error('Request body:', req.body);
        res.status(500).json({ error: 'Internal server error: ' + err.message });
    }
});


// GET /api/user/contributed-themes - Get themes where user has contributed
app.get('/api/user/contributed-themes', async (req, res) => {
    if (!req.session.user) {
        return res.status(401).json({ error: 'Not authenticated' });
    }

    try {
        const userId = req.session.user.id;
        const pool = await poolPromise;

        // Fetch all themes
        const themesResult = await pool.request().query('SELECT id, naziv FROM teme');
        const themes = themesResult.recordset;
        const contributedThemes = [];

        // For each theme, check if user has records in its Table_X
        for (const theme of themes) {
            const tableName = `Table_${theme.id}`;
            try {
                const checkResult = await pool.request()
                    .input('userId', sql.Int, userId)
                    .query(`SELECT TOP 1 id FROM ${tableName} WHERE dodao = @userId`);

                if (checkResult.recordset.length > 0) {
                    contributedThemes.push(theme);
                }
            } catch (err) {
                // Table might not exist yet
                console.warn(`Table ${tableName} check failed:`, err.message);
            }
        }

        res.json({ themes: contributedThemes });
    } catch (err) {
        console.error('Error fetching contributed themes:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/user/download-geojson/:temaId - Download user records for a theme as GeoJSON
app.get('/api/user/download-geojson/:temaId', async (req, res) => {
    if (!req.session.user) {
        return res.status(401).json({ error: 'Not authenticated' });
    }

    const { temaId } = req.params;
    if (!/^\d+$/.test(temaId)) {
        return res.status(400).json({ error: 'Invalid theme ID' });
    }

    try {
        const userId = req.session.user.id;
        const pool = await poolPromise;

        // Fetch theme name for filename
        const themeResult = await pool.request()
            .input('id', sql.Int, temaId)
            .query('SELECT naziv FROM teme WHERE id = @id');

        if (themeResult.recordset.length === 0) {
            return res.status(404).json({ error: 'Theme not found' });
        }
        const themeName = themeResult.recordset[0].naziv;

        // Fetch theme options for mapping numeric IDs to text
        const optionsResult = await pool.request()
            .input('tema_id', sql.Int, temaId)
            .query('SELECT tip, redosled, vrednost FROM teme_opcije WHERE tema_id = @tema_id');

        const optionsMap = {
            razred: {},
            vrsta: {},
            podvrsta: {}
        };
        optionsResult.recordset.forEach(row => {
            if (optionsMap[row.tip]) {
                optionsMap[row.tip][row.redosled] = row.vrednost;
            }
        });

        const tableName = `Table_${temaId}`;
        const recordsResult = await pool.request()
            .input('userId', sql.Int, userId)
            .query(`
                SELECT t.*, z.naziv as zapis_naziv, z.opis as zapis_opis
                FROM ${tableName} t
                LEFT JOIN zapisi z ON t.zapis = z.id
                WHERE t.dodao = @userId
            `);

        const records = recordsResult.recordset;

        // Construct GeoJSON
        const geojson = {
            type: 'FeatureCollection',
            features: records.map(record => {
                let coords = [];
                try {
                    coords = JSON.parse(record.tacke);
                } catch (e) {
                    console.error('Error parsing coordinates for record', record.id);
                }

                return {
                    type: 'Feature',
                    geometry: {
                        type: record.tacke0 || 'Point',
                        coordinates: coords
                    },
                    properties: {
                        id: record.id,
                        opis: record.opis,
                        vrsta: optionsMap.vrsta[record.vrsta] || record.vrsta,
                        podvrsta: optionsMap.podvrsta[record.podvrsta] || record.podvrsta,
                        razred: optionsMap.razred[record.razred] || record.razred,
                        vrijeme0: record.vrijeme0,
                        vrijeme1: record.vrijeme1,
                        izvor: record.izvor,
                        izmjena: record.izmjena,
                        zapis: record.zapis_naziv || record.zapis_opis || (record.zapis ? `Запис ID: ${record.zapis}` : null)
                    }
                };
            })
        };

        const filename = `${themeName}_vasi_podaci.geojson`.replace(/[/\\?%*:|"<>]/g, '-');
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`);
        res.send(JSON.stringify(geojson, null, 2));

    } catch (err) {
        console.error('Error generating GeoJSON:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.post('/api/login', authLimiter, async (req, res) => {
    // Bot Protection
    const botCheck = await validateBotProtection(req);
    if (!botCheck.valid) {
        return res.status(400).json({ error: botCheck.error });
    }

    const { username, password, remember, next } = req.body;

    try {
        const pool = await poolPromise;
        // Check if username matches email or username column
        const result = await pool.request()
            .input('username', sql.NVarChar, username)
            .query('SELECT * FROM korisnik WHERE (korisnik = @username OR eposta = @username)');

        if (result.recordset.length === 0) {
            return res.status(401).json({ error: 'неисправно корисничко име/е-пошта или лозинка' });
        }

        const user = result.recordset[0];
        const previousVisit = user.pristup1;

        // Check if user is blocked
        if (user.blokiran === 1 || user.blokiran === true) {
            return res.status(403).json({ error: 'Ваш налог је блокиран. Обратите се уреднику,' });
        }

        // Verify password
        if (!user.lozinka) {
            return res.status(401).json({ error: 'Овај налог је регистрован путем Google-а. Пријавите се преко Google дугмета.' });
        }

        const match = await bcrypt.compare(password, user.lozinka);
        if (!match) {
            return res.status(401).json({ error: 'неисправно корисничко име/е-пошта или лозинка' });
        }

        // Update access stats
        // Set pristup0 only if it's NULL (first login)
        // Always update pristup1 and increment brojac_pristupa
        await pool.request()
            .input('id', sql.Int, user.id)
            .query(`
                UPDATE korisnik 
                SET pristup0 = CASE WHEN pristup0 IS NULL THEN GETUTCDATE() ELSE pristup0 END,
            pristup1 = GETUTCDATE(),
            brojac_pristupa = ISNULL(brojac_pristupa, 0) + 1 
                WHERE id = @id
            `);

        // Set session with extended timeout if remember me is checked
        if (remember) {
            req.session.cookie.maxAge = 30 * 24 * 60 * 60 * 1000; // 30 days
        }

        req.session.user = {
            id: user.id,
            username: user.korisnik,
            email: user.eposta,
            urednik: user.urednik,
            previousVisit: previousVisit,
            statsAtLogin: {
                stavki: user.brojac_stavki || 0,
                zapisi: user.brojac_zapisa || 0,
                dogadjaji: user.brojac_dogadjaja || 0
            }
        };

        console.log(`✓ User ${user.id} authenticated. Saving session...`);
        req.session.save(err => {
            if (err) {
                console.error('CRITICAL: Session save error during login:', err);
                return res.status(500).json({ error: 'Internal server error' });
            }
            const redirectTarget = resolveLoginRedirect(next);
            console.log(`✓ Session saved for user ${user.id}. Redirecting to ${redirectTarget}`);
            res.json({ success: true, redirect: redirectTarget });
        });

    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// POST /api/auth/google - Google OAuth 2.0 / OpenID Connect Login & Registration
app.post('/api/auth/google', authLimiter, async (req, res) => {
    const { credential, access_token, next } = req.body;

    if (!credential && !access_token) {
        return res.status(400).json({ error: 'Недостаје Google акредитив.' });
    }

    try {
        let email, googleId, picture, givenName;

        if (credential) {
            // Verify Google token via Google OAuth2 tokeninfo endpoint
            const tokenRes = await axios.get(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
            const payload = tokenRes.data;

            // Verify audience matches our Client ID
            if (payload.aud !== process.env.GOOGLE_CLIENT_ID) {
                console.error('Google Auth: Invalid aud:', payload.aud);
                return res.status(401).json({ error: 'Неважећи Google ID клијента.' });
            }

            email = payload.email;
            googleId = payload.sub;
            picture = payload.picture;
            givenName = payload.given_name;
        } else if (access_token) {
            // Verify access_token via Google tokeninfo endpoint
            const tokeninfoRes = await axios.get(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(access_token)}`);
            if (tokeninfoRes.data.aud !== process.env.GOOGLE_CLIENT_ID && tokeninfoRes.data.azp !== process.env.GOOGLE_CLIENT_ID) {
                console.error('Google Auth: Invalid access_token aud:', tokeninfoRes.data.aud);
                return res.status(401).json({ error: 'Неважећи Google ID клијента.' });
            }

            // Fetch user info from Google userinfo endpoint
            const userinfoRes = await axios.get('https://www.googleapis.com/oauth2/v3/userinfo', {
                headers: { Authorization: `Bearer ${access_token}` }
            });
            const payload = userinfoRes.data;

            email = payload.email;
            googleId = payload.sub;
            picture = payload.picture;
            givenName = payload.given_name || payload.name;
        }

        if (!email) {
            return res.status(400).json({ error: 'Google није испоручио адресу е-поште.' });
        }

        const pool = await poolPromise;

        // 1. Check if user already exists (by google_id or email)
        const userResult = await pool.request()
            .input('googleId', sql.NVarChar, googleId)
            .input('email', sql.NVarChar, email)
            .query('SELECT * FROM korisnik WHERE google_id = @googleId OR eposta = @email');

        let user;

        if (userResult.recordset.length > 0) {
            user = userResult.recordset[0];

            // If account existed by email without google_id, link it now
            if (!user.google_id) {
                await pool.request()
                    .input('id', sql.Int, user.id)
                    .input('googleId', sql.NVarChar, googleId)
                    .query('UPDATE korisnik SET google_id = @googleId WHERE id = @id');
                user.google_id = googleId;
            }

            // Update profile picture if user doesn't have one and Google provides one
            if (!user.slika_url && picture) {
                await pool.request()
                    .input('id', sql.Int, user.id)
                    .input('picture', sql.NVarChar, picture)
                    .query('UPDATE korisnik SET slika_url = @picture WHERE id = @id');
            }
        } else {
            // 2. New user registration via Google
            const baseUsername = (givenName || email.split('@')[0]).replace(/[^a-zA-Z0-9а-яА-ЯёЁ_]/g, '');
            const username = (baseUsername.length > 0 ? baseUsername : 'korisnik').substring(0, 20);

            const insertResult = await pool.request()
                .input('email', sql.NVarChar, email)
                .input('username', sql.NVarChar, username)
                .input('googleId', sql.NVarChar, googleId)
                .input('picture', sql.NVarChar, picture || null)
                .query(`
                    INSERT INTO korisnik (eposta, korisnik, google_id, slika_url, pristup0, brojac_pristupa)
                    VALUES (@email, @username, @googleId, @picture, GETUTCDATE(), 0)
                    RETURNING *
                `);
            user = insertResult.recordset[0];
        }

        // Check if user is blocked or banned
        if (user.blokiran === 1 || user.blokiran === true || user.zabranjen === true) {
            return res.status(403).json({ error: 'Ваш налог је блокиран. Обратите се уреднику.' });
        }

        const previousVisit = user.pristup1;

        // Update access timestamps and counter
        await pool.request()
            .input('id', sql.Int, user.id)
            .query(`
                UPDATE korisnik 
                SET pristup0 = CASE WHEN pristup0 IS NULL THEN GETUTCDATE() ELSE pristup0 END,
                    pristup1 = GETUTCDATE(),
                    brojac_pristupa = ISNULL(brojac_pristupa, 0) + 1 
                WHERE id = @id
            `);

        // Set session with standard or extended timeout (30 days)
        req.session.cookie.maxAge = 30 * 24 * 60 * 60 * 1000;

        req.session.user = {
            id: user.id,
            username: user.korisnik,
            email: user.eposta,
            urednik: user.urednik,
            previousVisit: previousVisit,
            statsAtLogin: {
                stavki: user.brojac_stavki || 0,
                zapisi: user.brojac_zapisa || 0,
                dogadjaji: user.brojac_dogadjaja || 0
            }
        };

        console.log(`✓ Google User ${user.id} (${user.eposta}) authenticated. Saving session...`);
        req.session.save(err => {
            if (err) {
                console.error('CRITICAL: Session save error during Google login:', err);
                return res.status(500).json({ error: 'Internal server error' });
            }
            const redirectTarget = resolveLoginRedirect(next);
            console.log(`✓ Session saved for Google user ${user.id}. Redirecting to ${redirectTarget}`);
            res.json({ success: true, redirect: redirectTarget });
        });

    } catch (err) {
        console.error('Google Auth Error:', err.response?.data || err.message);
        res.status(500).json({ error: 'Грешка приликом провере Google налога.' });
    }
});

app.post('/api/register', authLimiter, async (req, res) => {
    // Bot Protection
    const botCheck = await validateBotProtection(req);
    if (!botCheck.valid) {
        return res.status(400).json({ error: botCheck.error });
    }

    const { email } = req.body;

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        return res.status(400).json({ error: 'Invalid email format' });
    }

    try {
        const pool = await poolPromise;

        // Check if email exists
        const checkResult = await pool.request()
            .input('email', sql.NVarChar, email)
            .query('SELECT id FROM korisnik WHERE eposta = @email');

        if (checkResult.recordset.length > 0) {
            return res.status(409).json({ error: 'Адреса е-поште се већ користи' });
        }

        // Generate random password
        const password = Math.random().toString(36).slice(-8);
        const hashedPassword = await bcrypt.hash(password, 10);

        // Insert new user
        // Note: 'korisnik' (username) is set to email initially or part of email
        const username = email.split('@')[0].substring(0, 20);

        await pool.request()
            .input('email', sql.NVarChar, email)
            .input('username', sql.NVarChar, username)
            .input('password', sql.NVarChar, hashedPassword)
            .query(`
                INSERT INTO korisnik (eposta, korisnik, lozinka, pristup0, brojac_pristupa)
                VALUES (@email, @username, @password, GETUTCDATE(), 0)
            `);

        // Send real email via Resend
        await sendEmail({
            to: email,
            subject: 'Лозинка за приступ',
            html: `Добродошли на стране карта.СРБ! 
<br><br>
Ваша лозинка за приступ странама је: '${password}'. 
<br><br>
Након што се пријавите у дијелу 'корисник' можете да промјените лозинку и унесете остале податке. У горњем десном углу се налази листа веза према свим функцијама које можете да користите, а предлажемо да почнете од везе 'упутство' која је означена упитником и која појашњава све могућности на странама.`
        });

        res.json({ success: true, message: 'Password sent to email' });

    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// POST /api/forgot-password
app.post('/api/forgot-password', authLimiter, async (req, res) => {
    // Bot Protection
    const botCheck = await validateBotProtection(req);
    if (!botCheck.valid) {
        return res.status(400).json({ error: botCheck.error });
    }

    const { email } = req.body;

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        return res.status(400).json({ error: 'Invalid email format' });
    }

    try {
        const pool = await poolPromise;

        // Check if email exists
        const result = await pool.request()
            .input('email', sql.NVarChar, email)
            .query('SELECT id FROM korisnik WHERE eposta = @email');

        if (result.recordset.length === 0) {
            return res.status(404).json({ error: 'User not found' });
        }

        // Generate new random password
        const newPassword = Math.random().toString(36).slice(-8);
        const hashedPassword = await bcrypt.hash(newPassword, 10);

        // Update password
        await pool.request()
            .input('email', sql.NVarChar, email)
            .input('password', sql.NVarChar, hashedPassword)
            .query('UPDATE korisnik SET lozinka = @password WHERE eposta = @email');

        // Send real email via Resend
        await sendEmail({
            to: email,
            subject: 'Заборављена лозинка',
            html: `Ваша нова лозинка је '${newPassword}'. У дијелу 'корисник' можете да измјените лозинку поред осталих ваших података.`
        });

        res.json({ success: true, message: 'Password sent to email' });

    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

app.post('/api/logout', (req, res) => {
    req.session.destroy(err => {
        if (err) {
            return res.status(500).json({ error: 'Could not log out' });
        }
        res.json({ success: true });
    });
});

// ============================================
// Urednik (Editor) API Routes - Zapisi Approval
// ============================================

// GET /api/urednik/zapisi/pending - Fetch pending zapisi (stanje='0')
app.get('/api/urednik/zapisi/pending', async (req, res) => {
    try {
        const _ownerPerms = await requireOwner(req, res);
        if (!_ownerPerms) return;

        const pool = await poolPromise;
        const result = await pool.request().query(`
            SELECT z.id, z.naziv, z.opis, t.naziv AS tema, k.korisnik, z.tagovi, z.created_at
            FROM zapisi z
            LEFT JOIN teme t ON z.tema_id = t.id
            LEFT JOIN korisnik k ON z.korisnik_id = k.id
            WHERE z.stanje = '0'
            ORDER BY z.created_at DESC
        `);

        res.json({
            success: true,
            results: result.recordset.map(row => ({
                id: row.id,
                naziv: row.naziv,
                opis: row.opis,
                tema: row.tema,
                korisnik: row.korisnik,
                tagovi: row.tagovi,
                created_at: row.created_at
            }))
        });

    } catch (err) {
        console.error('Error fetching pending zapisi:', err);
        res.status(500).json({ error: 'Грешка при добављању записа' });
    }
});

// POST /api/urednik/zapisi/process - Approve and/or delete zapisi
app.post('/api/urednik/zapisi/process', async (req, res) => {
    try {
        const perms = await requireOwner(req, res);
        if (!perms) return;

        const { approve, delete: deleteIds } = req.body;
        const pool = await poolPromise;
        let approvedCount = 0;
        let deletedCount = 0;

        // 3. Approve records (set stanje='1', odobrio, odobrio_vrijeme)
        if (approve && approve.length > 0) {
            const approveRequest = pool.request();
            approveRequest.input('odobrio', sql.Int, req.session.user.id);
            const placeholders = approve.map((_, i) => `@id${i}`).join(',');
            approve.forEach((id, i) => {
                approveRequest.input(`id${i}`, sql.Int, id);
            });

            const approveResult = await approveRequest.query(`
                UPDATE zapisi 
                SET stanje = '1', odobrio = @odobrio, odobrio_vrijeme = CURRENT_TIMESTAMP 
                WHERE id IN (${placeholders}) AND stanje = '0'
            `);
            approvedCount = approveResult.rowsAffected[0];
        }

        // 4. Delete records and their files
        if (deleteIds && deleteIds.length > 0) {
            // First, get file paths for cleanup
            const fileRequest = pool.request();
            const filePlaceholders = deleteIds.map((_, i) => `@id${i}`).join(',');
            deleteIds.forEach((id, i) => {
                fileRequest.input(`id${i}`, sql.Int, id);
            });

            const fileResult = await fileRequest.query(`
                SELECT id, file_path FROM zapisi WHERE id IN (${filePlaceholders}) AND stanje = '0'
            `);

            // Delete files from filesystem
            for (const record of fileResult.recordset) {
                if (record.file_path && fs.existsSync(record.file_path)) {
                    try {
                        fs.unlinkSync(record.file_path);
                        console.log(`Deleted file: ${record.file_path}`);
                    } catch (err) {
                        console.error(`Error deleting file ${record.file_path}:`, err);
                    }
                }
            }

            // Delete records from database
            const deleteRequest = pool.request();
            deleteIds.forEach((id, i) => {
                deleteRequest.input(`id${i}`, sql.Int, id);
            });

            const deleteResult = await deleteRequest.query(`
                DELETE FROM zapisi WHERE id IN (${filePlaceholders}) AND stanje = '0'
            `);
            deletedCount = deleteResult.rowsAffected[0];
        }

        res.json({
            success: true,
            approved: approvedCount,
            deleted: deletedCount
        });

    } catch (err) {
        console.error('Error processing zapisi:', err);
        res.status(500).json({ error: 'Грешка при обради записа' });
    }
});

// ============================================
// Urednik (Editor) API Routes - Dogadjaji Approval
// ============================================

// GET /api/urednik/dogadjaji/pending - Fetch pending dogadjaji (stanje='0')
app.get('/api/urednik/dogadjaji/pending', async (req, res) => {
    try {
        const _ownerPerms = await requireOwner(req, res);
        if (!_ownerPerms) return;

        await ensureDogadjajiNaslovSchema();
        const pool = await poolPromise;
        const result = await pool.request().query(`
            SELECT d.id, d.naslov, d.opis, d.pocetak, d.kraj, d.koordinate, d.izvor, d.unos, k.korisnik
            FROM dogadjaji d
            LEFT JOIN korisnik k ON d.korisnik_id = k.id
            WHERE d.stanje = '0'
            ORDER BY d.unos DESC
        `);

        res.json({
            success: true,
            results: result.recordset.map(row => ({
                id: row.id,
                naslov: row.naslov || deriveDogadjajNaslov(row.opis),
                opis: row.opis,
                pocetak: formatHistoricalDateSr(row.pocetak),
                kraj: formatHistoricalDateSr(row.kraj),
                koordinate: row.koordinate,
                izvor: row.izvor,
                korisnik: row.korisnik,
                unos: row.unos
            }))
        });

    } catch (err) {
        console.error('Error fetching pending dogadjaji:', err);
        res.status(500).json({ error: 'Грешка при добављању догађаја' });
    }
});

// POST /api/urednik/dogadjaji/process - Approve and/or delete dogadjaji
app.post('/api/urednik/dogadjaji/process', async (req, res) => {
    try {
        const perms = await requireOwner(req, res);
        if (!perms) return;

        const { approve, delete: deleteIds } = req.body;
        const pool = await poolPromise;
        let approvedCount = 0;
        let deletedCount = 0;

        // 3. Approve records (set stanje='1', odobrio, odobrio_vrijeme)
        if (approve && approve.length > 0) {
            const approveRequest = pool.request();
            approveRequest.input('odobrio', sql.Int, req.session.user.id);
            const placeholders = approve.map((_, i) => `@id${i}`).join(',');
            approve.forEach((id, i) => {
                approveRequest.input(`id${i}`, sql.Int, id);
            });

            const approveResult = await approveRequest.query(`
                UPDATE dogadjaji 
                SET stanje = '1', odobrio = @odobrio, odobrio_vrijeme = CURRENT_TIMESTAMP 
                WHERE id IN (${placeholders}) AND stanje = '0'
            `);
            approvedCount = approveResult.rowsAffected[0];
        }

        // 4. Delete records
        if (deleteIds && deleteIds.length > 0) {
            const deleteRequest = pool.request();
            const placeholders = deleteIds.map((_, i) => `@id${i}`).join(',');
            deleteIds.forEach((id, i) => {
                deleteRequest.input(`id${i}`, sql.Int, id);
            });

            const deleteResult = await deleteRequest.query(`
                DELETE FROM dogadjaji WHERE id IN (${placeholders}) AND stanje = '0'
            `);
            deletedCount = deleteResult.rowsAffected[0];
        }

        res.json({
            success: true,
            approved: approvedCount,
            deleted: deletedCount
        });

    } catch (err) {
        console.error('Error processing dogadjaji:', err);
        res.status(500).json({ error: 'Грешка при обради догађаја' });
    }
});

// ============================================
// Urednik (Editor) API Routes - Zapisi Search, Edit, Delete
// ============================================

// POST /api/urednik/zapisi/search - Search all zapisi (approved and pending)
app.post('/api/urednik/zapisi/search', async (req, res) => {
    try {
        const _ownerPerms = await requireOwner(req, res);
        if (!_ownerPerms) return;

        const { id, naziv, tema_id, korisnik, opis, tagovi, stanje } = req.body;
        const pool = await poolPromise;
        const request = pool.request();

        let query = `
            SELECT z.id, z.naziv, z.opis, z.tema_id, t.naziv AS tema, z.korisnik_id, k.korisnik,
                   z.tagovi, z.file_type, z.file_size, z.stanje, z.created_at
            FROM zapisi z
            LEFT JOIN teme t ON z.tema_id = t.id
            LEFT JOIN korisnik k ON z.korisnik_id = k.id
        `;
        const conditions = [];

        if (id && /^\d+$/.test(String(id).trim())) {
            conditions.push('z.id = @id');
            request.input('id', sql.Int, parseInt(String(id).trim(), 10));
        }
        if (naziv && naziv.trim()) {
            conditions.push('z.naziv LIKE @naziv');
            request.input('naziv', sql.NVarChar, `%${naziv.trim()}%`);
        }
        if (tema_id && /^\d+$/.test(String(tema_id).trim()) && String(tema_id).trim() !== '0') {
            conditions.push('z.tema_id = @tema_id');
            request.input('tema_id', sql.Int, parseInt(String(tema_id).trim(), 10));
        }
        if (korisnik && korisnik.trim()) {
            conditions.push('k.korisnik LIKE @korisnik');
            request.input('korisnik', sql.NVarChar, `%${korisnik.trim()}%`);
        }
        if (opis && opis.trim()) {
            conditions.push('z.opis LIKE @opis');
            request.input('opis', sql.NVarChar, `%${opis.trim()}%`);
        }
        if (tagovi && tagovi.trim()) {
            conditions.push('z.tagovi LIKE @tagovi');
            request.input('tagovi', sql.NVarChar, `%${tagovi.trim()}%`);
        }
        if (stanje === '0' || stanje === '1') {
            conditions.push('z.stanje = @stanje');
            request.input('stanje', sql.NVarChar, stanje);
        }

        if (conditions.length > 0) {
            query += ' WHERE ' + conditions.join(' AND ');
        }
        query += ' ORDER BY z.id DESC LIMIT 100';

        const result = await request.query(query);
        res.set('Cache-Control', 'no-store');
        res.json({ success: true, results: result.recordset });
    } catch (err) {
        console.error('Error searching urednik zapisi:', err);
        res.status(500).json({ error: 'Грешка при претрази записа' });
    }
});

// GET /api/urednik/zapisi/:id - Get single zapis details
app.get('/api/urednik/zapisi/:id', async (req, res) => {
    try {
        const _ownerPerms = await requireOwner(req, res);
        if (!_ownerPerms) return;

        const { id } = req.params;
        if (!/^\d+$/.test(id)) {
            return res.status(400).json({ error: 'Неисправан ID записа' });
        }

        const pool = await poolPromise;
        const result = await pool.request()
            .input('id', sql.Int, parseInt(id, 10))
            .query(`
                SELECT z.id, z.naziv, z.opis, z.tema_id, t.naziv AS tema, z.korisnik_id, k.korisnik,
                       z.tagovi, z.file_type, z.file_size, z.stanje, z.created_at
                FROM zapisi z
                LEFT JOIN teme t ON z.tema_id = t.id
                LEFT JOIN korisnik k ON z.korisnik_id = k.id
                WHERE z.id = @id
            `);

        if (result.recordset.length === 0) {
            return res.status(404).json({ error: 'Запис није пронађен' });
        }

        res.set('Cache-Control', 'no-store');
        res.json({ success: true, zapis: result.recordset[0] });
    } catch (err) {
        console.error('Error fetching urednik zapis:', err);
        res.status(500).json({ error: 'Грешка при учитавању записа' });
    }
});

// PUT /api/urednik/zapisi/:id - Edit zapis metadata
app.put('/api/urednik/zapisi/:id', async (req, res) => {
    try {
        const _ownerPerms = await requireOwner(req, res);
        if (!_ownerPerms) return;

        const { id } = req.params;
        if (!/^\d+$/.test(id)) {
            return res.status(400).json({ error: 'Неисправан ID записа' });
        }

        const { naziv, tema_id, opis, tagovi, stanje } = req.body;
        if (!naziv || !naziv.trim()) {
            return res.status(400).json({ error: 'Назив је обавезан' });
        }
        if (naziv.trim().length > 255) {
            return res.status(400).json({ error: 'Назив може имати највише 255 карактера' });
        }
        if (!tema_id || !/^\d+$/.test(String(tema_id))) {
            return res.status(400).json({ error: 'Тема је обавезна' });
        }
        if (!opis || !opis.trim()) {
            return res.status(400).json({ error: 'Опис је обавезан' });
        }
        if (opis.trim().length > 500) {
            return res.status(400).json({ error: 'Опис може имати највише 500 карактера' });
        }
        if (!tagovi || !tagovi.trim()) {
            return res.status(400).json({ error: 'Тагови су обавезни' });
        }
        if (tagovi.trim().length > 255) {
            return res.status(400).json({ error: 'Тагови могу имати највише 255 карактера' });
        }

        const pool = await poolPromise;
        const temaCheck = await pool.request()
            .input('tema_id', sql.Int, parseInt(String(tema_id), 10))
            .query('SELECT id FROM teme WHERE id = @tema_id');
        if (temaCheck.recordset.length === 0) {
            return res.status(400).json({ error: 'Неисправна тема' });
        }

        const reqUpdate = pool.request()
            .input('id', sql.Int, parseInt(id, 10))
            .input('naziv', sql.NVarChar, naziv.trim())
            .input('tema_id', sql.Int, parseInt(String(tema_id), 10))
            .input('opis', sql.NVarChar, opis.trim())
            .input('tagovi', sql.NVarChar, tagovi.trim());

        let updateSql = `
            UPDATE zapisi
            SET naziv = @naziv, tema_id = @tema_id, opis = @opis, tagovi = @tagovi
        `;
        if (stanje === '0' || stanje === '1') {
            reqUpdate.input('stanje', sql.NVarChar, stanje);
            updateSql += ', stanje = @stanje';
        }
        updateSql += ' WHERE id = @id';

        const result = await reqUpdate.query(updateSql);
        if (result.rowsAffected[0] === 0) {
            return res.status(404).json({ error: 'Запис није пронађен' });
        }

        res.json({ success: true, message: 'Запис је успјешно измијењен' });
    } catch (err) {
        console.error('Error updating urednik zapis:', err);
        res.status(500).json({ error: 'Грешка при измјени записа' });
    }
});

// DELETE /api/urednik/zapisi/:id - Delete zapis and its file
app.delete('/api/urednik/zapisi/:id', async (req, res) => {
    try {
        const _ownerPerms = await requireOwner(req, res);
        if (!_ownerPerms) return;

        const { id } = req.params;
        if (!/^\d+$/.test(id)) {
            return res.status(400).json({ error: 'Неисправан ID записа' });
        }

        const pool = await poolPromise;
        const existing = await pool.request()
            .input('id', sql.Int, parseInt(id, 10))
            .query('SELECT id, file_path, korisnik_id FROM zapisi WHERE id = @id');

        if (existing.recordset.length === 0) {
            return res.status(404).json({ error: 'Запис није пронађен' });
        }

        const record = existing.recordset[0];
        if (record.file_path && fs.existsSync(record.file_path)) {
            try {
                fs.unlinkSync(record.file_path);
            } catch (fileErr) {
                console.error(`Error deleting zapis file ${record.file_path}:`, fileErr);
            }
        }

        await pool.request()
            .input('id', sql.Int, parseInt(id, 10))
            .query('UPDATE dogadjaji SET zapis = NULL WHERE zapis = @id');

        await pool.request()
            .input('id', sql.Int, parseInt(id, 10))
            .query('DELETE FROM zapisi WHERE id = @id');

        if (record.korisnik_id) {
            await pool.request()
                .input('userId', sql.Int, record.korisnik_id)
                .query('UPDATE korisnik SET brojac_zapisa = GREATEST(COALESCE(brojac_zapisa, 0) - 1, 0) WHERE id = @userId');
        }

        res.json({ success: true, message: 'Запис је успјешно обрисан' });
    } catch (err) {
        console.error('Error deleting urednik zapis:', err);
        res.status(500).json({ error: 'Грешка при брисању записа' });
    }
});

// ============================================
// Urednik (Editor) API Routes - Dogadjaji Search, Edit, Delete
// ============================================

// POST /api/urednik/dogadjaji/search - Search all dogadjaji (approved and pending)
app.post('/api/urednik/dogadjaji/search', async (req, res) => {
    try {
        const _ownerPerms = await requireOwner(req, res);
        if (!_ownerPerms) return;

        const { id, opis, pocetak, kraj, izvor, korisnik, prostorno, vremenski, stanje } = req.body;
        await ensureDogadjajiNaslovSchema();
        const pool = await poolPromise;
        const request = pool.request();

        let query = `
            SELECT d.id, d.naslov, d.opis, d.pocetak, d.kraj, d.izvor, d.zapis, z.naziv AS zapis_naziv,
                   d.koordinate, d.stanje, d.unos, d.korisnik_id, k.korisnik
            FROM dogadjaji d
            LEFT JOIN korisnik k ON d.korisnik_id = k.id
            LEFT JOIN zapisi z ON d.zapis = z.id
        `;
        const conditions = [];

        if (id && /^\d+$/.test(String(id).trim())) {
            conditions.push('d.id = @id');
            request.input('id', sql.Int, parseInt(String(id).trim(), 10));
        }
        if (opis && opis.trim()) {
            conditions.push("(COALESCE(d.naslov, '') LIKE @opis OR d.opis LIKE @opis)");
            request.input('opis', sql.NVarChar, `%${opis.trim()}%`);
        }
        if (pocetak && pocetak.trim()) {
            const pVal = normalizeHistoricalTimestamp(pocetak, false);
            conditions.push('d.pocetak >= @pocetak');
            request.input('pocetak', sql.DateTime2, pVal);
        }
        if (kraj && kraj.trim()) {
            const kVal = normalizeHistoricalTimestamp(kraj, true);
            conditions.push('d.kraj <= @kraj');
            request.input('kraj', sql.DateTime2, kVal);
        }
        if (izvor && izvor.trim()) {
            const izvVal = izvor.trim();
            if (izvVal === '1') {
                conditions.push("d.izvor IS NOT NULL AND d.izvor != ''");
            } else if (izvVal === '0') {
                conditions.push("(d.izvor IS NULL OR d.izvor = '')");
            } else {
                conditions.push('d.izvor LIKE @izvor');
                request.input('izvor', sql.NVarChar, `%${izvVal}%`);
            }
        }
        if (korisnik && korisnik.trim()) {
            conditions.push('k.korisnik LIKE @korisnik');
            request.input('korisnik', sql.NVarChar, `%${korisnik.trim()}%`);
        }
        if (prostorno === '1') {
            conditions.push("d.koordinate IS NOT NULL AND d.koordinate != ''");
        } else if (prostorno === '0') {
            conditions.push("(d.koordinate IS NULL OR d.koordinate = '')");
        }
        if (vremenski === '1') {
            conditions.push('d.kraj IS NOT NULL AND d.kraj != d.pocetak');
        } else if (vremenski === '0') {
            conditions.push('(d.kraj IS NULL OR d.kraj = d.pocetak)');
        }
        if (stanje === '0' || stanje === '1') {
            conditions.push('d.stanje = @stanje');
            request.input('stanje', sql.NVarChar, stanje);
        }

        if (conditions.length > 0) {
            query += ' WHERE ' + conditions.join(' AND ');
        }
        query += ' ORDER BY d.id DESC LIMIT 100';

        const result = await request.query(query);
        const results = result.recordset.map(row => ({
            id: row.id,
            naslov: row.naslov || deriveDogadjajNaslov(row.opis),
            opis: row.opis,
            pocetak: row.pocetak,
            kraj: row.kraj,
            pocetak_fmt: formatHistoricalDateSr(row.pocetak),
            kraj_fmt: formatHistoricalDateSr(row.kraj),
            izvor: row.izvor,
            zapis: row.zapis,
            zapis_naziv: row.zapis_naziv || null,
            koordinate: row.koordinate,
            stanje: row.stanje,
            korisnik: row.korisnik,
            unos: row.unos ? new Date(row.unos).toLocaleString('sr-RS') : ''
        }));

        res.set('Cache-Control', 'no-store');
        res.json({ success: true, results });
    } catch (err) {
        console.error('Error searching urednik dogadjaji:', err);
        res.status(500).json({ error: 'Грешка при претрази догађаја' });
    }
});

// GET /api/urednik/dogadjaji/:id - Get single dogadjaj details
app.get('/api/urednik/dogadjaji/:id', async (req, res) => {
    try {
        const _ownerPerms = await requireOwner(req, res);
        if (!_ownerPerms) return;

        const { id } = req.params;
        if (!/^\d+$/.test(id)) {
            return res.status(400).json({ error: 'Неисправан ID догађаја' });
        }

        await ensureDogadjajiNaslovSchema();
        const pool = await poolPromise;
        const result = await pool.request()
            .input('id', sql.Int, parseInt(id, 10))
            .query(`
                SELECT d.id, d.naslov, d.opis, d.pocetak, d.kraj, d.izvor, d.zapis, z.naziv AS zapis_naziv,
                       d.koordinate, d.stanje, d.unos, d.korisnik_id, k.korisnik
                FROM dogadjaji d
                LEFT JOIN korisnik k ON d.korisnik_id = k.id
                LEFT JOIN zapisi z ON d.zapis = z.id
                WHERE d.id = @id
            `);

        if (result.recordset.length === 0) {
            return res.status(404).json({ error: 'Догађај није пронађен' });
        }

        res.set('Cache-Control', 'no-store');
        res.json({ success: true, dogadjaj: result.recordset[0] });
    } catch (err) {
        console.error('Error fetching urednik dogadjaj:', err);
        res.status(500).json({ error: 'Грешка при учитавању догађаја' });
    }
});

// PUT /api/urednik/dogadjaji/:id - Edit dogadjaj
app.put('/api/urednik/dogadjaji/:id', async (req, res) => {
    try {
        const _ownerPerms = await requireOwner(req, res);
        if (!_ownerPerms) return;

        const { id } = req.params;
        if (!/^\d+$/.test(id)) {
            return res.status(400).json({ error: 'Неисправан ID догађаја' });
        }

        const { naslov, opis, pocetak, kraj, izvor, zapis, koordinate, stanje } = req.body;
        if (!opis || opis.trim().length < 10) {
            return res.status(400).json({ error: 'Опис мора имати најмање 10 карактера' });
        }
        if (opis.trim().length > 500) {
            return res.status(400).json({ error: 'Опис може имати највише 500 карактера' });
        }
        if (!pocetak || !String(pocetak).trim()) {
            return res.status(400).json({ error: 'Почетак је обавезан' });
        }
        if (!izvor || !izvor.trim()) {
            return res.status(400).json({ error: 'Извор је обавезан' });
        }
        if (izvor.trim().length > 500) {
            return res.status(400).json({ error: 'Извор може имати највише 500 карактера' });
        }

        let parsedZapis = null;
        if (zapis !== undefined && zapis !== null && String(zapis).trim() !== '') {
            const trimmedZapis = String(zapis).trim();
            if (!/^\d+$/.test(trimmedZapis)) {
                return res.status(400).json({ error: 'Неисправан ID записа' });
            }
            parsedZapis = parseInt(trimmedZapis, 10);
        }

        const pVal = normalizeHistoricalTimestamp(pocetak, false);
        const kVal = kraj && String(kraj).trim() ? normalizeHistoricalTimestamp(kraj, false) : null;
        if (isHistoricalEndBeforeStart(pVal, kVal)) {
            return res.status(400).json({ error: 'Вријеме краја мора бити послије почетка!' });
        }

        await ensureDogadjajiNaslovSchema();
        const finalNaslov = (naslov && String(naslov).trim())
            ? String(naslov).trim().slice(0, 160)
            : deriveDogadjajNaslov(opis.trim());
        const pool = await poolPromise;
        const reqUpdate = pool.request()
            .input('id', sql.Int, parseInt(id, 10))
            .input('naslov', sql.NVarChar, finalNaslov)
            .input('opis', sql.NVarChar, opis.trim())
            .input('pocetak', sql.DateTime2, pVal)
            .input('kraj', sql.DateTime2, kVal)
            .input('izvor', sql.NVarChar, izvor.trim())
            .input('zapis', sql.Int, parsedZapis)
            .input('koordinate', sql.NVarChar, koordinate && String(koordinate).trim() ? String(koordinate).trim() : null);

        let updateSql = `
            UPDATE dogadjaji
            SET naslov = @naslov, opis = @opis, pocetak = @pocetak, kraj = @kraj,
                izvor = @izvor, zapis = @zapis, koordinate = @koordinate
        `;
        if (stanje === '0' || stanje === '1') {
            reqUpdate.input('stanje', sql.NVarChar, stanje);
            updateSql += ', stanje = @stanje';
        }
        updateSql += ' WHERE id = @id';

        const result = await reqUpdate.query(updateSql);
        if (result.rowsAffected[0] === 0) {
            return res.status(404).json({ error: 'Догађај није пронађен' });
        }

        res.json({ success: true, message: 'Догађај је успјешно измијењен' });
    } catch (err) {
        console.error('Error updating urednik dogadjaj:', err);
        res.status(500).json({ error: 'Грешка при измјени догађаја' });
    }
});

// DELETE /api/urednik/dogadjaji/:id - Delete dogadjaj
app.delete('/api/urednik/dogadjaji/:id', async (req, res) => {
    try {
        const _ownerPerms = await requireOwner(req, res);
        if (!_ownerPerms) return;

        const { id } = req.params;
        if (!/^\d+$/.test(id)) {
            return res.status(400).json({ error: 'Неисправан ID догађаја' });
        }

        const pool = await poolPromise;
        const existing = await pool.request()
            .input('id', sql.Int, parseInt(id, 10))
            .query('SELECT id, korisnik_id FROM dogadjaji WHERE id = @id');

        if (existing.recordset.length === 0) {
            return res.status(404).json({ error: 'Догађај није пронађен' });
        }

        const record = existing.recordset[0];
        await pool.request()
            .input('id', sql.Int, parseInt(id, 10))
            .query('DELETE FROM dogadjaji WHERE id = @id');

        if (record.korisnik_id) {
            await pool.request()
                .input('userId', sql.Int, record.korisnik_id)
                .query('UPDATE korisnik SET brojac_dogadjaja = GREATEST(COALESCE(brojac_dogadjaja, 0) - 1, 0) WHERE id = @userId');
        }

        res.json({ success: true, message: 'Догађај је успјешно обрисан' });
    } catch (err) {
        console.error('Error deleting urednik dogadjaj:', err);
        res.status(500).json({ error: 'Грешка при брисању догађаја' });
    }
});

// ============================================
// Stavke (Theme Items) Urednik API Routes
// ============================================

// GET /api/v2/urednik/stavke/pending-summary - List themes with pending counts
app.get('/api/v2/urednik/stavke/pending-summary', async (req, res) => {
    try {
        const perms = await requireUrednikAccess(req, res);
        if (!perms) return;

        const pool = await poolPromise;
        const themesResult = await pool.request().query('SELECT id, naziv FROM teme');
        const allThemes = themesResult.recordset || [];
        const themes = perms.isOwner
            ? allThemes
            : allThemes.filter(t => perms.canModerateTema(t.id));
        const summary = [];

        for (const theme of themes) {
            const tableName = `Table_${theme.id}`;
            try {
                const countResult = await pool.request().query(`SELECT COUNT(*) as count FROM ${tableName} WHERE stanje = '0'`);
                const pendingCount = countResult.recordset[0].count;
                if (pendingCount > 0) {
                    summary.push({
                        id: theme.id,
                        naziv: theme.naziv,
                        count: pendingCount
                    });
                }
            } catch (err) {
                // Table might not exist or other issues, skip
            }
        }

        // Sort by count descending
        summary.sort((a, b) => b.count - a.count);
        res.json({ success: true, results: summary });

    } catch (err) {
        console.error('Error fetching stavke pending summary:', err);
        res.status(500).json({ error: 'Грешка при добављању извјештаја' });
    }
});

// GET /api/v2/urednik/stavke/pending/:tema_id - Detailed pending items for a theme
app.get('/api/v2/urednik/stavke/pending/:tema_id', async (req, res) => {
    try {
        const perms = await requireUrednikAccess(req, res);
        if (!perms) return;

        const { tema_id } = req.params;
        if (!/^\d+$/.test(tema_id)) {
            return res.status(400).json({ error: 'Неисправан ID теме' });
        }

        if (!perms.canModerateTema(tema_id)) {
            return res.status(403).json({ error: 'Немате дозволу за ову тему' });
        }

        const tableName = `Table_${tema_id}`;
        const pool = await poolPromise;

        // 1. Fetch pending records - Join with zapisi for filename
        const pendingResult = await pool.request().query(`
            SELECT t.ID, t.vrsta, t.podvrsta, t.razred, t.vrijeme0, t.vrijeme1, 
                   t.tacke, t.tacke0, t.opis, t.izvor, t.dodao, t.dodao_vrijeme, t.tv, t.tp, t.zapis,
                   COALESCE(t.broj, 1) AS broj,
                   k.korisnik, z.naziv as zapis_naziv
            FROM ${tableName} t
            LEFT JOIN korisnik k ON t.dodao = k.id
            LEFT JOIN zapisi z ON t.zapis = z.id
            WHERE t.stanje = '0'
            ORDER BY t.dodao_vrijeme DESC
        `);
        const pending = pendingResult.recordset;

        if (pending.length === 0) {
            return res.json({ success: true, pending: [], existing: [] });
        }

        // 2. Calculate time window
        let minDate = null;
        let maxDate = null;
        pending.forEach(row => {
            if (row.vrijeme0 && (!minDate || row.vrijeme0 < minDate)) minDate = row.vrijeme0;
            if (row.vrijeme1 && (!maxDate || row.vrijeme1 > maxDate)) maxDate = row.vrijeme1;
        });

        // 3. Fetch existing records in window - Join with zapisi
        let existing = [];
        if (minDate && maxDate) {
            const request = pool.request();
            request.input('min', sql.DateTime2, minDate);
            request.input('max', sql.DateTime2, maxDate);
            const existingResult = await request.query(`
                SELECT t.ID, t.vrsta, t.podvrsta, t.razred, t.vrijeme0, t.vrijeme1, t.tacke0, t.tacke, t.opis, t.izvor, t.dodao_vrijeme, t.izmjenio_vrijeme, t.tp, t.tv, t.zapis,
                       COALESCE(t.broj, 1) AS broj,
                       z.naziv as zapis_naziv
                FROM ${tableName} t
                LEFT JOIN zapisi z ON t.zapis = z.id
                WHERE t.stanje = '1' AND (
                    (t.vrijeme0 <= @max AND t.vrijeme1 >= @min)
                )
            `);
            existing = existingResult.recordset;
        }

        // 4. Fetch theme options for display mapping
        const optionsResult = await pool.request()
            .input('tema_id', sql.Int, tema_id)
            .query('SELECT tip, redosled, vrednost FROM teme_opcije WHERE tema_id = @tema_id');

        const options = { razred: {}, vrsta: {}, podvrsta: {} };
        optionsResult.recordset.forEach(row => {
            if (options[row.tip]) options[row.tip][row.redosled] = row.vrednost;
        });

        res.json({
            success: true,
            pending: pending.map(row => ({
                ...row,
                vrijeme0_fmt: formatHistoricalDateSr(row.vrijeme0),
                vrijeme1_fmt: formatHistoricalDateSr(row.vrijeme1)
            })),
            existing: existing,
            options: options
        });

    } catch (err) {
        console.error('Error fetching stavke pending detail:', err);
        res.status(500).json({ error: 'Грешка при добављању детаља' });
    }
});

// POST /api/v2/urednik/stavke/process - Bulk approve/delete stavke
app.post('/api/v2/urednik/stavke/process', async (req, res) => {
    try {
        const perms = await requireUrednikAccess(req, res);
        if (!perms) return;

        const { tema_id, approve, delete: deleteIds } = req.body;
        if (!/^\d+$/.test(tema_id)) {
            return res.status(400).json({ error: 'Неисправан ID теме' });
        }

        if (!perms.canModerateTema(tema_id)) {
            return res.status(403).json({ error: 'Немате дозволу за ову тему' });
        }

        const tableName = `Table_${tema_id}`;
        const pool = await poolPromise;
        let approvedCount = 0;
        let deletedCount = 0;

        if (approve && approve.length > 0) {
            const request = pool.request();
            request.input('odobrio', sql.Int, req.session.user.id);
            const placeholders = approve.map((_, i) => `@id${i}`).join(',');
            approve.forEach((id, i) => request.input(`id${i}`, sql.Int, id));
            const result = await request.query(`UPDATE ${tableName} SET stanje = '1', odobrio = @odobrio, odobrio_vrijeme = GETUTCDATE() WHERE ID IN (${placeholders}) AND stanje = '0'`);
            approvedCount = result.rowsAffected[0];
        }

        if (deleteIds && deleteIds.length > 0) {
            const request = pool.request();
            const placeholders = deleteIds.map((_, i) => `@id${i}`).join(',');
            deleteIds.forEach((id, i) => request.input(`id${i}`, sql.Int, id));
            const result = await request.query(`DELETE FROM ${tableName} WHERE ID IN (${placeholders}) AND stanje = '0'`);
            deletedCount = result.rowsAffected[0];
        }

        if (approvedCount > 0 || deletedCount > 0) {
            invalidateThemeSearchCaches(tema_id);
        }

        res.json({ success: true, approved: approvedCount, deleted: deletedCount });

    } catch (err) {
        console.error('Error processing stavke:', err);
        res.status(500).json({ error: 'Грешка при обради' });
    }
});

// ============================================
// Novosti (News) API Routes
// ============================================

// POST /api/novosti (Insert new news)
app.post('/api/novosti', async (req, res) => {
    try {
        // 1. Authentication & editor check
        const _ownerPerms = await requireOwner(req, res);
        if (!_ownerPerms) return;

        const { opis, vaznost, posalji_epostom } = req.body;
        const korisnik_id = req.session.user.id;
        const parsedVaznost = Number.isInteger(Number(vaznost)) ? Number(vaznost) : 0;
        const safeVaznost = [0, 1, 2].includes(parsedVaznost) ? parsedVaznost : 0;
        const shouldSendEmail = posalji_epostom === undefined ? (safeVaznost === 2) : Boolean(posalji_epostom);

        // 2. Validation
        if (!opis) {
            return res.status(400).json({ error: 'Опис је обавезан.' });
        }

        if (opis.length < 10) {
            return res.status(400).json({ error: 'Опис мора имати најмање 10 карактера.' });
        }

        if (opis.length > 4000) {
            return res.status(400).json({ error: 'Опис не смије бити дужи од 4000 карактера.' });
        }

        const pool = await poolPromise;
        const request = pool.request();

        request.input('opis', sql.NVarChar, opis);
        request.input('uneo', sql.Int, korisnik_id);
        request.input('vaznost', sql.Int, safeVaznost);

        // Insert with current server time (UTC)
        await request.query(`
            INSERT INTO novosti (vrijeme, opis, uneo, vaznost)
            VALUES (GETUTCDATE(), @opis, @uneo, @vaznost)
        `);

        // Send notifications to subscribers only when requested
        let emailSentCount = 0;
        let pushSentCount = 0;
        if (shouldSendEmail) {
            try {
                console.log('Fetching subscribers for news notification...');
                const subscribersResult = await pool.request()
                    .query("SELECT id, eposta, COALESCE(kanal_obavjestenja, 'email') AS kanal_obavjestenja FROM korisnik WHERE obavjestenja IS TRUE");
                const subscriberRows = subscribersResult.recordset || [];

                console.log(`Found ${subscriberRows.length} subscribers.`);

                const subject = safeVaznost === 2
                    ? 'Важна новост на странама Карта.СРБ'
                    : 'Новости на странама Карта.СРБ';
                const pushTitle = safeVaznost === 2
                    ? 'Важна новост — Карта.СРБ'
                    : 'Новост — Карта.СРБ';
                const plainNewsBody = String(opis || '').replace(/<[^>]*>/g, '').trim();
                const pushBody = plainNewsBody.length > 180
                    ? plainNewsBody.slice(0, 177) + '...'
                    : plainNewsBody;

                const emailRecipients = [];
                for (const row of subscriberRows) {
                    const channel = normalizeNotificationChannel(row.kanal_obavjestenja);
                    let deliveredViaPush = 0;
                    if (channel === 'push' || channel === 'oba') {
                        const pushRes = await sendPushToUser(pool, row.id, {
                            title: pushTitle,
                            body: pushBody || 'Објављена је нова вијест на Карта.СРБ.',
                            url: '/karta.html',
                            tag: 'karta-novosti',
                            renotify: true
                        });
                        deliveredViaPush = pushRes.delivered;
                        if (deliveredViaPush > 0) {
                            pushSentCount++;
                        }
                    }

                    if (row.eposta && (channel === 'email' || channel === 'oba' || (channel === 'push' && deliveredViaPush === 0))) {
                        emailRecipients.push(row.eposta);
                    }
                }

                if (emailRecipients.length > 0) {
                    const data = await sendEmail({
                        to: 'kontakt@1.xn--80aa2azak.xn--90a3ac', // Primary recipient (self)
                        bcc: emailRecipients,
                        subject: subject,
                        html: `На странама Карта.СРБ је објављена новост: '${opis}'.
<br><br>
Ако желите да се одјавите са примања ових порука или да пређете на „пуш“ обавјештења, то можете да учините у дијелу "корисник"!`
                    });
                    emailSentCount = emailRecipients.length;
                    console.log('News notifications sent successfully (email:', emailSentCount, ', push:', pushSentCount, '):', data);
                } else if (pushSentCount > 0) {
                    console.log('News notifications sent via Web Push only to', pushSentCount, 'users.');
                }
            } catch (emailErr) {
                console.error('Error sending news notifications:', emailErr);
                // Non-blocking error for the user
            }
        }

        res.json({
            success: true,
            message: shouldSendEmail
                ? `Новости успјешно додате (послато е-поштом: ${emailSentCount}).`
                : 'Новости успјешно додате.',
            vaznost: safeVaznost,
            emailSent: shouldSendEmail,
            emailSentCount
        });

    } catch (err) {
        console.error('Error in novosti insert:', err);
        res.status(500).json({ error: 'Грешка при упису новости.' });
    }
});

// PUT /api/novosti/:id/vaznost (Update importance of an existing news item)
app.put('/api/novosti/:id/vaznost', async (req, res) => {
    try {
        const _ownerPerms = await requireOwner(req, res);
        if (!_ownerPerms) return;

        const id = parseInt(req.params.id, 10);
        const parsedVaznost = parseInt(req.body.vaznost, 10);

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ error: 'Неисправан ИД новости.' });
        }
        if (![0, 1, 2].includes(parsedVaznost)) {
            return res.status(400).json({ error: 'Неисправна важност (дозвољено: 0, 1 или 2).' });
        }

        const pool = await poolPromise;
        const request = pool.request();
        request.input('id', sql.Int, id);
        request.input('vaznost', sql.Int, parsedVaznost);

        const result = await request.query(`
            UPDATE novosti SET vaznost = @vaznost WHERE id = @id
        `);

        if (!result.rowsAffected || result.rowsAffected[0] === 0) {
            return res.status(404).json({ error: 'Новост није пронађена.' });
        }

        res.json({ success: true, id, vaznost: parsedVaznost });
    } catch (err) {
        console.error('Error updating novosti vaznost:', err);
        res.status(500).json({ error: 'Грешка при измјени важности новости.' });
    }
});

// PUT /api/novosti/:id (Edit opis, vrijeme, vaznost of an existing news item)
app.put('/api/novosti/:id', async (req, res) => {
    try {
        const _ownerPerms = await requireOwner(req, res);
        if (!_ownerPerms) return;

        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ error: 'Неисправан ИД новости.' });
        }

        const opis = req.body.opis ? String(req.body.opis).trim() : '';
        if (opis.length < 10) {
            return res.status(400).json({ error: 'Опис мора имати најмање 10 карактера.' });
        }
        if (opis.length > 4000) {
            return res.status(400).json({ error: 'Опис не смије бити дужи од 4000 карактера.' });
        }

        const parsedVaznost = req.body.vaznost !== undefined ? parseInt(req.body.vaznost, 10) : 0;
        if (![0, 1, 2].includes(parsedVaznost)) {
            return res.status(400).json({ error: 'Неисправна важност (дозвољено: 0, 1 или 2).' });
        }

        let parsedVrijeme = null;
        if (req.body.vrijeme && String(req.body.vrijeme).trim()) {
            let vStr = String(req.body.vrijeme).trim();
            if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(vStr)) {
                vStr = vStr.replace(' ', 'T') + ':00';
            } else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(vStr)) {
                vStr += ':00';
            }
            const d = new Date(vStr);
            if (isNaN(d.getTime())) {
                return res.status(400).json({ error: 'Неисправан датум/вријеме.' });
            }
            parsedVrijeme = d;
        }

        const pool = await poolPromise;
        const request = pool.request()
            .input('id', sql.Int, id)
            .input('opis', sql.NVarChar, opis)
            .input('vaznost', sql.Int, parsedVaznost);

        let updateSql = 'UPDATE novosti SET opis = @opis, vaznost = @vaznost';
        if (parsedVrijeme) {
            request.input('vrijeme', sql.DateTime2, parsedVrijeme);
            updateSql += ', vrijeme = @vrijeme';
        }
        updateSql += ' WHERE id = @id RETURNING id, vrijeme, opis, COALESCE(vaznost, 0) AS vaznost';

        const result = await request.query(updateSql);
        if (!result.recordset || result.recordset.length === 0) {
            return res.status(404).json({ error: 'Новост није пронађена.' });
        }

        res.json({
            success: true,
            message: 'Новост је успјешно измијењена.',
            novost: result.recordset[0]
        });
    } catch (err) {
        console.error('Error updating novost:', err);
        res.status(500).json({ error: 'Грешка при измјени новости.' });
    }
});

// DELETE /api/novosti/:id (Delete an existing news item)
app.delete('/api/novosti/:id', async (req, res) => {
    try {
        const _ownerPerms = await requireOwner(req, res);
        if (!_ownerPerms) return;

        const id = parseInt(req.params.id, 10);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ error: 'Неисправан ИД новости.' });
        }

        const pool = await poolPromise;
        const result = await pool.request()
            .input('id', sql.Int, id)
            .query('DELETE FROM novosti WHERE id = @id');

        if (!result.rowsAffected || result.rowsAffected[0] === 0) {
            return res.status(404).json({ error: 'Новост није пронађена.' });
        }

        res.json({ success: true, message: 'Новост је успјешно обрисана.' });
    } catch (err) {
        console.error('Error deleting novost:', err);
        res.status(500).json({ error: 'Грешка при брисању новости.' });
    }
});

// GET /api/novosti (Fetch news)
app.get('/api/novosti', async (req, res) => {
    try {
        const pool = await poolPromise;
        // Fetch top 25, ordered by time DESC
        const result = await pool.request().query('SELECT TOP 25 id, vrijeme, opis, COALESCE(vaznost, 0) AS vaznost FROM novosti ORDER BY vrijeme DESC');

        res.json(result.recordset);
    } catch (err) {
        console.error('Error fetching novosti:', err);
        res.status(500).json({ error: 'Грешка при добављању новости.' });
    }
});

// GET /api/opste/stats (General statistics for Opste tab, cached 3 min to avoid repeated DB load)
const OPSTE_STATS_CACHE_TTL_MS = 3 * 60 * 1000;
let opsteStatsCache = { data: null, expiresAt: 0 };

app.get('/api/opste/stats', async (req, res) => {
    try {
        const now = Date.now();
        if (opsteStatsCache.data && now < opsteStatsCache.expiresAt) {
            return res.json(opsteStatsCache.data);
        }

        const pool = await poolPromise;

        // 1. Basic counts
        const novostiCount = await pool.request().query('SELECT COUNT(*) as count FROM novosti');
        const temeCount = await pool.request().query('SELECT COUNT(*) as count FROM teme');
        const dogadjajiCount = await pool.request().query('SELECT COUNT(*) as count FROM dogadjaji WHERE stanje = \'1\'');
        const zapisiCount = await pool.request().query('SELECT COUNT(*) as count FROM zapisi WHERE stanje = \'1\'');
        const korisnikCount = await pool.request().query('SELECT COUNT(*) as count FROM korisnik');

        // 2. Sum of all Table_X records
        const themesResult = await pool.request().query('SELECT id FROM teme');
        const themes = themesResult.recordset;
        let stavkiTotal = 0;

        for (const theme of themes) {
            const tableName = `Table_${theme.id}`;
            try {
                const stavkiResult = await pool.request().query(`SELECT COUNT(*) as count FROM ${tableName} WHERE stanje = '1'`);
                // Ensure integer addition, Postgres returns COUNT as string (bigint)
                stavkiTotal += parseInt(stavkiResult.recordset[0].count, 10) || 0;
            } catch (err) {
                // Ignore if table doesn't exist
            }
        }

        // 3. Top 5 contributors
        // Formula: (brojac_stavki * 10) + (brojac_dogadjaja * 5) + (brojac_zapisa * 5) + comment_points
        // comment_points: +1 per upvote from another user (cu.user_id <> c.creator), capped at 5 per comment
        await ensureKorisnikPodrskaColumn(pool);
        const topContributors = await pool.request().query(`
            WITH comment_points AS (
                SELECT
                    c.creator AS user_id,
                    SUM(LEAST(c.cnt, 5))::int AS misljenja_poeni
                FROM (
                    SELECT
                        cm.id,
                        cm.creator,
                        COUNT(cu.id) AS cnt
                    FROM comments cm
                    INNER JOIN comment_upvotes cu
                        ON cu.comment_id = cm.id
                       AND cu.user_id <> cm.creator
                    WHERE cm.creator IS NOT NULL
                    GROUP BY cm.id, cm.creator
                ) c
                GROUP BY c.creator
            )
            SELECT
                k.korisnik,
                k.slika_url,
                k.nivo_podrske,
                k.urednik,
                COALESCE(k.brojac_stavki, 0) AS brojac_stavki,
                COALESCE(k.brojac_dogadjaja, 0) AS brojac_dogadjaja,
                COALESCE(k.brojac_zapisa, 0) AS brojac_zapisa,
                COALESCE(cp.misljenja_poeni, 0) AS misljenja_poeni,
                (
                    COALESCE(k.brojac_stavki, 0) * 10
                    + COALESCE(k.brojac_dogadjaja, 0) * 5
                    + COALESCE(k.brojac_zapisa, 0) * 5
                    + COALESCE(cp.misljenja_poeni, 0)
                ) AS points
            FROM korisnik k
            LEFT JOIN comment_points cp ON cp.user_id = k.id
            WHERE (
                COALESCE(k.brojac_stavki, 0) * 10
                + COALESCE(k.brojac_dogadjaja, 0) * 5
                + COALESCE(k.brojac_zapisa, 0) * 5
                + COALESCE(cp.misljenja_poeni, 0)
            ) > 0
            ORDER BY points DESC, k.id ASC
            LIMIT 10
        `);

        const payload = {
            pregled: {
                novosti: novostiCount.recordset[0].count,
                tema: temeCount.recordset[0].count,
                stavki: stavkiTotal,
                dogadjaja: dogadjajiCount.recordset[0].count,
                zapisa: zapisiCount.recordset[0].count,
                korisnika: korisnikCount.recordset[0].count
            },
            izbor: topContributors.recordset.map(u => {
                const pts = parseInt(u.points, 10) || 0;
                const nivo = u.nivo_podrske || null;
                let avatarRing = null;
                if (isOwnerValue(u.urednik) || pts >= AVATAR_TIER3_POINTS || nivo === 'zaduzbinar') {
                    avatarRing = 'gold';
                } else if (pts >= AVATAR_TIER2_POINTS || nivo === 'dobrotvor') {
                    avatarRing = 'silver';
                }
                return {
                    username: u.korisnik,
                    slika_url: u.slika_url || null,
                    nivo_podrske: nivo,
                    avatar_ring: avatarRing,
                    gold_ring: avatarRing === 'gold',
                    stavki: parseInt(u.brojac_stavki, 10) || 0,
                    dogadjaja: parseInt(u.brojac_dogadjaja, 10) || 0,
                    zapisa: parseInt(u.brojac_zapisa, 10) || 0,
                    misljenja_poeni: parseInt(u.misljenja_poeni, 10) || 0,
                    points: pts
                };
            })
        };

        opsteStatsCache = { data: payload, expiresAt: now + OPSTE_STATS_CACHE_TTL_MS };
        res.json(payload);

    } catch (err) {
        console.error('Error fetching opste stats:', err);
        res.status(500).json({ error: 'Грешка при добављању статистике.' });
    }
});

// ============================================
// Urednik (Editor) API Routes - User Management
// ============================================

// GET /api/urednik/users/search - List and search users with filters, sorting, and pagination
app.get('/api/urednik/users/search', async (req, res) => {
    try {
        const perms = await requireOwner(req, res);
        if (!perms) return;

        const q = String(req.query.q || '').trim();
        const filter = String(req.query.filter || 'all').trim().toLowerCase();
        const sort = String(req.query.sort || 'last_login').trim().toLowerCase();
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 25));
        const offset = (page - 1) * limit;

        const pool = await poolPromise;
        await ensurePermissionSchema(pool);

        const conditions = [];
        const baseInputs = {};

        if (q.length > 0) {
            conditions.push(`(
                COALESCE(k.korisnik, '') LIKE @search
                OR COALESCE(k.eposta, '') LIKE @search
                OR COALESCE(k.ime, '') LIKE @search
                OR COALESCE(k.prezime, '') LIKE @search
            )`);
            baseInputs.search = `%${q}%`;
        }

        if (filter === 'urednici') {
            conditions.push(`(
                LOWER(COALESCE(CAST(k.urednik AS TEXT), '')) IN ('1', 'true', 't', 'vlasnik')
                OR EXISTS (SELECT 1 FROM korisnik_tema_prava p WHERE p.korisnik_id = k.id AND p.nivo = 'urednik')
            )`);
        } else if (filter === 'direktan') {
            conditions.push(`(
                k.moze_ucitati IS TRUE
                OR EXISTS (SELECT 1 FROM korisnik_tema_prava p WHERE p.korisnik_id = k.id AND p.nivo = 'direktan_unos')
            )`);
        } else if (filter === 'blokirani') {
            conditions.push('k.blokiran IS TRUE');
        }

        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

        let orderByClause = 'ORDER BY k.pristup1 DESC NULLS LAST, k.id DESC';
        if (sort === 'newest') {
            orderByClause = 'ORDER BY k.pristup0 DESC NULLS LAST, k.id DESC';
        } else if (sort === 'most_active') {
            orderByClause = 'ORDER BY (COALESCE(k.brojac_stavki, 0) + COALESCE(k.brojac_dogadjaja, 0) + COALESCE(k.brojac_zapisa, 0)) DESC, COALESCE(k.brojac_pristupa, 0) DESC, k.id DESC';
        } else if (sort === 'logins') {
            orderByClause = 'ORDER BY COALESCE(k.brojac_pristupa, 0) DESC, k.pristup1 DESC NULLS LAST, k.id DESC';
        } else if (sort === 'name') {
            orderByClause = "ORDER BY LOWER(COALESCE(k.korisnik, '')) ASC, k.id ASC";
        }

        const countReq = pool.request();
        const dataReq = pool.request();
        if (baseInputs.search !== undefined) {
            countReq.input('search', sql.NVarChar, baseInputs.search);
            dataReq.input('search', sql.NVarChar, baseInputs.search);
        }
        dataReq.input('limit', sql.Int, limit);
        dataReq.input('offset', sql.Int, offset);

        const [countResult, dataResult] = await Promise.all([
            countReq.query(`SELECT COUNT(*) AS total FROM korisnik k ${whereClause}`),
            dataReq.query(`
                SELECT k.id, k.korisnik, k.eposta, k.urednik, k.moze_ucitati, k.blokiran,
                       k.pristup0, k.pristup1,
                       COALESCE(k.brojac_pristupa, 0) AS brojac_pristupa,
                       (COALESCE(k.brojac_stavki, 0) + COALESCE(k.brojac_dogadjaja, 0) + COALESCE(k.brojac_zapisa, 0)) AS brojac_doprinosa,
                       (SELECT COUNT(*) FROM korisnik_tema_prava p WHERE p.korisnik_id = k.id AND p.nivo = 'urednik') AS urednik_tema_cnt,
                       (SELECT COUNT(*) FROM korisnik_tema_prava p WHERE p.korisnik_id = k.id AND p.nivo = 'direktan_unos') AS direktan_tema_cnt
                FROM korisnik k
                ${whereClause}
                ${orderByClause}
                LIMIT @limit OFFSET @offset
            `)
        ]);

        const total = parseInt(countResult.recordset?.[0]?.total, 10) || 0;
        const totalPages = Math.max(1, Math.ceil(total / limit));

        res.set('Cache-Control', 'no-store');
        res.json({
            success: true,
            total,
            page,
            limit,
            totalPages,
            results: (dataResult.recordset || []).map(r => ({
                id: r.id,
                korisnik: r.korisnik,
                eposta: r.eposta,
                pristup0: r.pristup0 || null,
                pristup1: r.pristup1 || null,
                brojac_pristupa: parseInt(r.brojac_pristupa, 10) || 0,
                brojac_doprinosa: parseInt(r.brojac_doprinosa, 10) || 0,
                is_owner: isOwnerValue(r.urednik),
                moze_ucitati: r.moze_ucitati === 1 || r.moze_ucitati === true,
                blokiran: r.blokiran === 1 || r.blokiran === true,
                urednik_tema_cnt: parseInt(r.urednik_tema_cnt, 10) || 0,
                direktan_tema_cnt: parseInt(r.direktan_tema_cnt, 10) || 0
            }))
        });
    } catch (err) {
        console.error('Error searching users:', err);
        res.status(500).json({ error: 'Грешка при претрази корисника' });
    }
});

// GET /api/urednik/users/:id - Get detailed user info, stats, and per-theme permissions
app.get('/api/urednik/users/:id', async (req, res) => {
    try {
        const perms = await requireOwner(req, res);
        if (!perms) return;

        const { id } = req.params;
        const pool = await poolPromise;
        await ensurePermissionSchema(pool);
        await ensureKorisnikPodrskaColumn(pool);

        // Fetch user data, per-theme permissions, and list of all themes in parallel
        const [userResult, pravaResult, temeResult] = await Promise.all([
            pool.request()
                .input('id', sql.Int, id)
                .query(`
                    SELECT k.id, k.ime, k.prezime, k.korisnik, k.eposta, k.slika_url, k.pristup0, k.pristup1,
                           k.brojac_pristupa, k.brojac_stavki, k.brojac_zapisa, k.brojac_dogadjaja,
                           (SELECT COUNT(*) FROM comments c WHERE c.creator = k.id) AS brojac_misljenja,
                           k.moze_ucitati, k.urednik, k.blokiran, k.napomena, k.nivo_podrske
                    FROM korisnik k
                    WHERE k.id = @id
                `),
            pool.request()
                .input('id', sql.Int, id)
                .query('SELECT tema_id, nivo FROM korisnik_tema_prava WHERE korisnik_id = @id'),
            pool.request()
                .query('SELECT id, naziv FROM teme ORDER BY id')
        ]);

        if (userResult.recordset.length === 0) {
            return res.status(404).json({ error: 'Корисник није пронађен' });
        }

        const user = userResult.recordset[0];
        user.brojac_misljenja = parseInt(user.brojac_misljenja, 10) || 0;
        user.is_owner = isOwnerValue(user.urednik);
        user.tema_prava = (pravaResult.recordset || []).map(r => ({
            tema_id: Number(r.tema_id),
            nivo: r.nivo
        }));

        res.set('Cache-Control', 'no-store');
        res.json({
            success: true,
            user,
            teme: (temeResult.recordset || []).map(t => ({ id: Number(t.id), naziv: t.naziv }))
        });
    } catch (err) {
        console.error('Error fetching user details:', err);
        res.status(500).json({ error: 'Грешка при добављању података о кориснику' });
    }
});

// POST /api/urednik/users/update - Update user status and per-theme permissions (Owner only)
app.post('/api/urednik/users/update', async (req, res) => {
    try {
        const perms = await requireOwner(req, res);
        if (!perms) return;

        const { id, moze_ucitati, blokiran, napomena, tema_prava, nivo_podrske } = req.body;
        const targetId = parseInt(id, 10);

        if (!Number.isInteger(targetId) || targetId <= 0) {
            return res.status(400).json({ error: 'Недостаје ID корисника' });
        }

        const normalizedNivoPodrske = (nivo_podrske && VALID_PODRSKA_NIVOI.has(String(nivo_podrske).trim()))
            ? String(nivo_podrske).trim()
            : null;

        const pool = await poolPromise;
        await ensurePermissionSchema(pool);
        await ensureKorisnikPodrskaColumn(pool);

        // Protect owner account from being blocked
        const targetCheck = await pool.request()
            .input('id', sql.Int, targetId)
            .query('SELECT urednik FROM korisnik WHERE id = @id');

        if (targetCheck.recordset.length === 0) {
            return res.status(404).json({ error: 'Корисник није пронађен' });
        }

        const targetIsOwner = isOwnerValue(targetCheck.recordset[0].urednik);
        if (targetIsOwner && blokiran) {
            return res.status(400).json({ error: 'Главни уредник (власник) не може бити блокиран' });
        }

        await pool.request()
            .input('id', sql.Int, targetId)
            .input('moze_ucitati', sql.Bit, moze_ucitati ? 1 : 0)
            .input('blokiran', sql.Bit, targetIsOwner ? 0 : (blokiran ? 1 : 0))
            .input('napomena', sql.NVarChar, napomena || null)
            .input('nivo_podrske', sql.NVarChar, normalizedNivoPodrske)
            .query(`
                UPDATE korisnik 
                SET moze_ucitati = @moze_ucitati, 
                    blokiran = @blokiran, 
                    napomena = @napomena,
                    nivo_podrske = @nivo_podrske
                WHERE id = @id
            `);

        // Invalidate opste stats cache so updated gold ring reflects immediately
        opsteStatsCache = { data: null, expiresAt: 0 };

        // Update per-theme permissions if provided (replace cleanly)
        if (Array.isArray(tema_prava)) {
            await pool.request()
                .input('korisnik_id', sql.Int, targetId)
                .query('DELETE FROM korisnik_tema_prava WHERE korisnik_id = @korisnik_id');

            for (const entry of tema_prava) {
                const tid = parseInt(entry && entry.tema_id, 10);
                const nivo = entry && entry.nivo;
                if (Number.isInteger(tid) && tid > 0 && (nivo === 'direktan_unos' || nivo === 'urednik')) {
                    await pool.request()
                        .input('korisnik_id', sql.Int, targetId)
                        .input('tema_id', sql.Int, tid)
                        .input('nivo', sql.NVarChar, nivo)
                        .query(`
                            INSERT INTO korisnik_tema_prava (korisnik_id, tema_id, nivo)
                            VALUES (@korisnik_id, @tema_id, @nivo)
                            ON CONFLICT (korisnik_id, tema_id) DO UPDATE SET nivo = EXCLUDED.nivo
                        `);
                }
            }
        }

        // Immediately invalidate cached permissions so changes take effect right away
        invalidateUserPermissions(targetId);

        res.json({ success: true, message: 'Подаци успјешно ажурирани' });
    } catch (err) {
        console.error('Error updating user:', err);
        res.status(500).json({ error: 'Грешка при ажурирању корисника' });
    }
});

// ============================================
// Urednik (Editor) API Routes - Summary Counts & Backup Tracking
// ============================================

async function ensureCommentsModerationColumn(pool) {
    await pool.request().query(`
        ALTER TABLE comments ADD COLUMN IF NOT EXISTS pregledano_downvotes INTEGER DEFAULT 0
    `);
}

async function ensureBekapLogTable(pool) {
    await pool.request().query(`
        CREATE TABLE IF NOT EXISTS bekap_log (
            id SERIAL PRIMARY KEY,
            created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
            korisnik_id INTEGER,
            tip VARCHAR(20) DEFAULT 'baza',
            napomena VARCHAR(255)
        )
    `);
    await pool.request().query(`
        ALTER TABLE bekap_log ADD COLUMN IF NOT EXISTS tip VARCHAR(20) DEFAULT 'baza'
    `);
}

function collectUploadFiles(rootDir, sinceDate) {
    const files = [];
    let totalSize = 0;
    if (!fs.existsSync(rootDir)) {
        return { files, totalSize };
    }
    const sinceMs = sinceDate ? new Date(sinceDate).getTime() : null;

    function walk(dir) {
        let entries;
        try {
            entries = fs.readdirSync(dir, { withFileTypes: true });
        } catch (e) {
            return;
        }
        for (const entry of entries) {
            const fullPath = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                walk(fullPath);
            } else if (entry.isFile()) {
                try {
                    const stat = fs.statSync(fullPath);
                    if (!sinceMs || stat.mtimeMs > sinceMs) {
                        const relPath = path.relative(rootDir, fullPath).replace(/\\/g, '/');
                        files.push({ fullPath, relPath, size: stat.size, mtime: stat.mtime });
                        totalSize += stat.size;
                    }
                } catch (e) {
                    // Skip unreadable file
                }
            }
        }
    }

    walk(rootDir);
    return { files, totalSize };
}

function formatBackupFilenameTimestamp(date = new Date()) {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    const hh = String(date.getHours()).padStart(2, '0');
    const mi = String(date.getMinutes()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}_${hh}-${mi}`;
}

// GET /api/urednik/summary-counts - Pending approval counts, reported opinions count, and backup status
app.get('/api/urednik/summary-counts', async (req, res) => {
    try {
        const perms = await requireUrednikAccess(req, res);
        if (!perms) return;

        const pool = await poolPromise;

        // Fast scoped path for Theme Editors (only count pending stavke in their assigned themes)
        if (!perms.isOwner) {
            let pendingStavki = 0;
            for (const tid of perms.editorTemaIds) {
                try {
                    const r = await pool.request().query(`SELECT COUNT(*) AS pending_cnt FROM Table_${tid} WHERE stanje = '0'`);
                    pendingStavki += parseInt(r.recordset[0]?.pending_cnt, 10) || 0;
                } catch (e) {
                    // Table might not exist yet
                }
            }
            res.set('Cache-Control', 'no-store');
            return res.json({
                success: true,
                isOwner: false,
                pendingStavki
            });
        }

        await Promise.all([
            ensureBekapLogTable(pool),
            ensureCommentsModerationColumn(pool),
            ensurePosebniNalaziSchema(),
            ensurePostaSchema()
        ]);

        const [
            pendingDogadjajiRes,
            pendingZapisiRes,
            reportedRes,
            themesRes,
            lastDbBackupRes,
            lastFilesBackupRes,
            pendingNalaziRes,
            unreadPostaRes
        ] = await Promise.all([
            pool.request().query("SELECT COUNT(*) AS count FROM dogadjaji WHERE stanje = '0'"),
            pool.request().query("SELECT COUNT(*) AS count FROM zapisi WHERE stanje = '0'"),
            pool.request().query('SELECT COUNT(*) AS count FROM comments WHERE downvote_count > COALESCE(pregledano_downvotes, 0)'),
            pool.request().query('SELECT id FROM teme'),
            pool.request().query("SELECT id, created_at, napomena FROM bekap_log WHERE COALESCE(tip, 'baza') = 'baza' ORDER BY created_at DESC LIMIT 1"),
            pool.request().query("SELECT id, created_at, napomena FROM bekap_log WHERE tip = 'fajlovi' ORDER BY created_at DESC LIMIT 1"),
            pool.request().query("SELECT COUNT(*) AS count FROM posebni_nalazi WHERE status = 'pending'"),
            pool.request().query("SELECT COUNT(*) AS count FROM posta_poruke WHERE smer = 'in' AND procitano = FALSE")
        ]);
        const pendingNalazi = parseInt(pendingNalaziRes.recordset[0]?.count, 10) || 0;
        const unreadPosta = parseInt(unreadPostaRes.recordset[0]?.count, 10) || 0;

        const pendingDogadjaja = parseInt(pendingDogadjajiRes.recordset[0]?.count, 10) || 0;
        const pendingZapisa = parseInt(pendingZapisiRes.recordset[0]?.count, 10) || 0;
        const reportedMisljenja = parseInt(reportedRes.recordset[0]?.count, 10) || 0;
        const themes = themesRes.recordset || [];
        const lastBackupRow = lastDbBackupRes.recordset[0] || null;
        const lastBackupAt = lastBackupRow ? lastBackupRow.created_at : null;
        const lastFilesBackupRow = lastFilesBackupRes.recordset[0] || null;
        const lastFileBackupAt = lastFilesBackupRow ? lastFilesBackupRow.created_at : null;

        // Pending stavki across all themes + new stavki since last backup in one pass per theme
        let pendingStavki = 0;
        let newStavki = 0;

        for (const theme of themes) {
            const tableName = `Table_${theme.id}`;
            try {
                if (lastBackupAt) {
                    const r = await pool.request()
                        .input('since', sql.DateTime2, lastBackupAt)
                        .query(`
                            SELECT
                                SUM(CASE WHEN stanje = '0' THEN 1 ELSE 0 END) AS pending_cnt,
                                SUM(CASE WHEN dodao_vrijeme > @since THEN 1 ELSE 0 END) AS new_cnt
                            FROM ${tableName}
                        `);
                    pendingStavki += parseInt(r.recordset[0]?.pending_cnt, 10) || 0;
                    newStavki += parseInt(r.recordset[0]?.new_cnt, 10) || 0;
                } else {
                    const r = await pool.request().query(`
                        SELECT
                            SUM(CASE WHEN stanje = '0' THEN 1 ELSE 0 END) AS pending_cnt,
                            COUNT(*) AS total_cnt
                        FROM ${tableName}
                    `);
                    pendingStavki += parseInt(r.recordset[0]?.pending_cnt, 10) || 0;
                    newStavki += parseInt(r.recordset[0]?.total_cnt, 10) || 0;
                }
            } catch (e) {
                // Table might not exist yet for new themes
            }
        }

        let newDogadjaji = 0;
        let newZapisi = 0;
        let newMisljenja = 0;

        if (lastBackupAt) {
            const [dRes, zRes, cRes] = await Promise.all([
                pool.request().input('since', sql.DateTime2, lastBackupAt)
                    .query('SELECT COUNT(*) AS count FROM dogadjaji WHERE unos > @since'),
                pool.request().input('since', sql.DateTime2, lastBackupAt)
                    .query('SELECT COUNT(*) AS count FROM zapisi WHERE created_at > @since'),
                pool.request().input('since', sql.DateTime2, lastBackupAt)
                    .query('SELECT COUNT(*) AS count FROM comments WHERE created > @since')
            ]);
            newDogadjaji = parseInt(dRes.recordset[0]?.count, 10) || 0;
            newZapisi = parseInt(zRes.recordset[0]?.count, 10) || 0;
            newMisljenja = parseInt(cRes.recordset[0]?.count, 10) || 0;
        } else {
            const [dRes, zRes, cRes] = await Promise.all([
                pool.request().query('SELECT COUNT(*) AS count FROM dogadjaji'),
                pool.request().query('SELECT COUNT(*) AS count FROM zapisi'),
                pool.request().query('SELECT COUNT(*) AS count FROM comments')
            ]);
            newDogadjaji = parseInt(dRes.recordset[0]?.count, 10) || 0;
            newZapisi = parseInt(zRes.recordset[0]?.count, 10) || 0;
            newMisljenja = parseInt(cRes.recordset[0]?.count, 10) || 0;
        }

        const newEntriesSinceBackup = newStavki + newDogadjaji + newZapisi + newMisljenja;
        const uploadsRoot = path.join(__dirname, 'uploads');
        const deltaFiles = collectUploadFiles(uploadsRoot, lastFileBackupAt);

        res.set('Cache-Control', 'no-store');
        res.json({
            success: true,
            isOwner: true,
            pendingStavki,
            pendingDogadjaja,
            pendingZapisa,
            reportedMisljenja,
            pendingNalazi,
            unreadPosta,
            backup: {
                lastBackupAt,
                napomena: lastBackupRow ? lastBackupRow.napomena : null,
                newEntriesSinceBackup,
                breakdown: {
                    stavki: newStavki,
                    dogadjaji: newDogadjaji,
                    zapisi: newZapisi,
                    misljenja: newMisljenja
                }
            },
            filesBackup: {
                lastFileBackupAt,
                newFilesCount: deltaFiles.files.length,
                newFilesSizeBytes: deltaFiles.totalSize
            }
        });
    } catch (err) {
        console.error('Error fetching urednik summary counts:', err);
        res.status(500).json({ error: 'Грешка при учитавању прегледа' });
    }
});

// GET /api/urednik/system-analytics - Owner-only system health, resources, activity trends & recent errors
let systemAnalyticsCache = { data: null, expiresAt: 0 };
const SYSTEM_ANALYTICS_CACHE_TTL_MS = 60 * 1000;

app.get('/api/urednik/system-analytics', async (req, res) => {
    try {
        const perms = await requireOwner(req, res);
        if (!perms) return;

        const forceRefresh = req.query.refresh === '1';
        const now = Date.now();
        if (!forceRefresh && systemAnalyticsCache.data && now < systemAnalyticsCache.expiresAt) {
            res.set('Cache-Control', 'no-store');
            return res.json({
                ...systemAnalyticsCache.data,
                fromCache: true,
                recentErrors: recentServerErrors.slice(0, RECENT_ERRORS_MAX),
                recentSlowRequests: recentSlowRequests.slice(0, RECENT_SLOW_MAX)
            });
        }

        const pool = await poolPromise;

        // Safe query helper so an optional/missing table never breaks the dashboard
        const safeQuery = async (sqlText, fallbackRows = []) => {
            try {
                const r = await pool.query(sqlText);
                return r.rows || fallbackRows;
            } catch (e) {
                return fallbackRows;
            }
        };

        const [
            dbSizeRows,
            topTablesRows,
            pgConnRows,
            sessionRows,
            pushRows,
            userStatsRows,
            dogadjajiStatsRows,
            zapisiStatsRows,
            commentsStatsRows,
            kontaktStatsRows,
            themesRows,
            publicSummaryRows,
            publicTopRows
        ] = await Promise.all([
            safeQuery(`SELECT pg_database_size(current_database())::bigint AS db_size_bytes`),
            safeQuery(`
                SELECT
                    relname AS table_name,
                    pg_total_relation_size(relid)::bigint AS total_bytes,
                    COALESCE(n_live_tup, 0)::bigint AS approx_rows
                FROM pg_stat_user_tables
                ORDER BY pg_total_relation_size(relid) DESC
                LIMIT 6
            `),
            safeQuery(`SELECT COUNT(*)::int AS active_connections FROM pg_stat_activity WHERE datname = current_database()`),
            safeQuery(`SELECT COUNT(*)::int AS active_sessions FROM "session" WHERE expire > NOW()`),
            safeQuery(`SELECT COUNT(*)::int AS total_subs, COUNT(DISTINCT user_id)::int AS unique_users FROM push_subscriptions`),
            safeQuery(`
                SELECT
                    COUNT(*)::int AS total_users,
                    COUNT(*) FILTER (WHERE google_id IS NOT NULL AND google_id <> '')::int AS google_users,
                    COUNT(*) FILTER (WHERE pristup0 >= NOW() - INTERVAL '7 days')::int AS new_7d,
                    COUNT(*) FILTER (WHERE pristup0 >= NOW() - INTERVAL '30 days')::int AS new_30d,
                    COUNT(*) FILTER (WHERE pristup0 >= NOW() - INTERVAL '30 days' AND google_id IS NOT NULL AND google_id <> '')::int AS new_google_30d,
                    COUNT(*) FILTER (WHERE pristup1 >= NOW() - INTERVAL '24 hours')::int AS active_24h,
                    COUNT(*) FILTER (WHERE pristup1 >= NOW() - INTERVAL '7 days')::int AS active_7d,
                    COUNT(*) FILTER (WHERE pristup1 >= NOW() - INTERVAL '30 days')::int AS active_30d
                FROM korisnik
            `),
            safeQuery(`
                SELECT
                    COUNT(*) FILTER (WHERE unos >= NOW() - INTERVAL '7 days')::int AS new_7d,
                    COUNT(*) FILTER (WHERE unos >= NOW() - INTERVAL '30 days')::int AS new_30d
                FROM dogadjaji
            `),
            safeQuery(`
                SELECT
                    COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days')::int AS new_7d,
                    COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '30 days')::int AS new_30d
                FROM zapisi
            `),
            safeQuery(`
                SELECT
                    COUNT(*) FILTER (WHERE created >= NOW() - INTERVAL '7 days')::int AS new_7d,
                    COUNT(*) FILTER (WHERE created >= NOW() - INTERVAL '30 days')::int AS new_30d
                FROM comments
            `),
            safeQuery(`
                SELECT
                    COUNT(*) FILTER (WHERE poslato_u >= NOW() - INTERVAL '7 days')::int AS new_7d,
                    COUNT(*) FILTER (WHERE poslato_u >= NOW() - INTERVAL '30 days')::int AS new_30d
                FROM kontakt_poruke
            `),
            safeQuery(`SELECT id, naziv FROM teme ORDER BY id ASC`),
            safeQuery(`
                SELECT
                    COUNT(*) FILTER (WHERE aktivan = TRUE)::int AS active_sets,
                    COALESCE(SUM(COALESCE(pregleda, 0)), 0)::bigint AS total_views
                FROM javni_prikazi
            `),
            safeQuery(`
                SELECT
                    jp.slug,
                    jp.naslov,
                    jp.broj_stavki,
                    COALESCE(jp.pregleda, 0)::int AS pregleda,
                    jp.poslednji_pregled,
                    t.naziv AS tema_naziv
                FROM javni_prikazi jp
                LEFT JOIN teme t ON jp.tema_id = t.id
                WHERE jp.aktivan = TRUE
                ORDER BY COALESCE(jp.pregleda, 0) DESC, jp.azuriran DESC
                LIMIT 6
            `)
        ]);

        // Aggregate stavke activity (7d & 30d) + top growing themes in last 30d
        let stavke7d = 0;
        let stavke30d = 0;
        const themeGrowth = [];
        for (const t of themesRows) {
            const tableName = `table_${t.id}`;
            try {
                const r = await pool.query(`
                    SELECT
                        COUNT(*) FILTER (WHERE dodao_vrijeme >= NOW() - INTERVAL '7 days')::int AS c7,
                        COUNT(*) FILTER (WHERE dodao_vrijeme >= NOW() - INTERVAL '30 days')::int AS c30,
                        COUNT(*) FILTER (WHERE stanje = '1')::int AS total_approved
                    FROM "${tableName}"
                `);
                const row = r.rows[0] || {};
                const c7 = parseInt(row.c7, 10) || 0;
                const c30 = parseInt(row.c30, 10) || 0;
                const totalApproved = parseInt(row.total_approved, 10) || 0;
                stavke7d += c7;
                stavke30d += c30;
                if (c30 > 0) {
                    themeGrowth.push({ id: t.id, naziv: t.naziv, new30d: c30, new7d: c7, totalApproved });
                }
            } catch (e) {
                // Table may not exist yet
            }
        }
        themeGrowth.sort((a, b) => b.new30d - a.new30d || b.totalApproved - a.totalApproved);

        // Disk usage for uploads/ (Render 15 GB persistent disk)
        const uploadsRoot = path.join(__dirname, 'uploads');
        const allUploads = collectUploadFiles(uploadsRoot, null);
        const diskLimitBytes = 15 * 1024 * 1024 * 1024;
        const mem = process.memoryUsage();
        const ramLimitBytes = 512 * 1024 * 1024; // Render Starter plan = 512 MB

        const uRow = userStatsRows[0] || {};
        const dRow = dogadjajiStatsRows[0] || {};
        const zRow = zapisiStatsRows[0] || {};
        const cRow = commentsStatsRows[0] || {};
        const kRow = kontaktStatsRows[0] || {};
        const pRow = pushRows[0] || {};
        const pubRow = publicSummaryRows[0] || {};

        const payload = {
            success: true,
            generatedAt: new Date().toISOString(),
            fromCache: false,
            server: {
                uptimeSeconds: Math.floor(process.uptime()),
                startedAt: SERVER_STARTED_AT.toISOString(),
                nodeVersion: process.version,
                nodeEnv: process.env.NODE_ENV || 'development',
                memory: {
                    rssBytes: mem.rss,
                    heapUsedBytes: mem.heapUsed,
                    heapTotalBytes: mem.heapTotal,
                    limitBytes: ramLimitBytes
                },
                pgPool: {
                    totalCount: typeof pool.totalCount === 'number' ? pool.totalCount : null,
                    idleCount: typeof pool.idleCount === 'number' ? pool.idleCount : null,
                    waitingCount: typeof pool.waitingCount === 'number' ? pool.waitingCount : null,
                    activeDbConnections: parseInt(pgConnRows[0]?.active_connections, 10) || 0
                }
            },
            storage: {
                uploadsFileCount: allUploads.files.length,
                uploadsSizeBytes: allUploads.totalSize,
                uploadsLimitBytes: diskLimitBytes,
                dbSizeBytes: parseInt(dbSizeRows[0]?.db_size_bytes, 10) || 0,
                topTables: topTablesRows.map(r => ({
                    tableName: r.table_name,
                    totalBytes: parseInt(r.total_bytes, 10) || 0,
                    approxRows: parseInt(r.approx_rows, 10) || 0
                }))
            },
            sessions: {
                activeSessions: parseInt(sessionRows[0]?.active_sessions, 10) || 0,
                pushSubscriptions: parseInt(pRow.total_subs, 10) || 0,
                pushUsers: parseInt(pRow.unique_users, 10) || 0
            },
            activity: {
                users: {
                    total: parseInt(uRow.total_users, 10) || 0,
                    googleTotal: parseInt(uRow.google_users, 10) || 0,
                    new7d: parseInt(uRow.new_7d, 10) || 0,
                    new30d: parseInt(uRow.new_30d, 10) || 0,
                    newGoogle30d: parseInt(uRow.new_google_30d, 10) || 0,
                    active24h: parseInt(uRow.active_24h, 10) || 0,
                    active7d: parseInt(uRow.active_7d, 10) || 0,
                    active30d: parseInt(uRow.active_30d, 10) || 0
                },
                content: {
                    stavke7d,
                    stavke30d,
                    dogadjaji7d: parseInt(dRow.new_7d, 10) || 0,
                    dogadjaji30d: parseInt(dRow.new_30d, 10) || 0,
                    zapisi7d: parseInt(zRow.new_7d, 10) || 0,
                    zapisi30d: parseInt(zRow.new_30d, 10) || 0,
                    comments7d: parseInt(cRow.new_7d, 10) || 0,
                    comments30d: parseInt(cRow.new_30d, 10) || 0,
                    kontakt7d: parseInt(kRow.new_7d, 10) || 0,
                    kontakt30d: parseInt(kRow.new_30d, 10) || 0
                },
                topGrowingThemes: themeGrowth.slice(0, 5)
            },
            publicShares: {
                activeSets: parseInt(pubRow.active_sets, 10) || 0,
                totalViews: parseInt(pubRow.total_views, 10) || 0,
                topSets: publicTopRows.map(r => ({
                    slug: r.slug,
                    naslov: r.naslov,
                    temaNaziv: r.tema_naziv || '',
                    brojStavki: parseInt(r.broj_stavki, 10) || 0,
                    pregleda: parseInt(r.pregleda, 10) || 0,
                    poslednjiPregled: r.poslednji_pregled || null
                }))
            },
            recentErrors: recentServerErrors.slice(0, RECENT_ERRORS_MAX),
            recentSlowRequests: recentSlowRequests.slice(0, RECENT_SLOW_MAX)
        };

        systemAnalyticsCache = { data: payload, expiresAt: now + SYSTEM_ANALYTICS_CACHE_TTL_MS };
        res.set('Cache-Control', 'no-store');
        res.json(payload);
    } catch (err) {
        console.error('Error fetching system analytics:', err);
        res.status(500).json({ error: 'Грешка при учитавању системске аналитике.' });
    }
});

// GET /api/urednik/backup/database - Stream compressed JSON backup (.json.gz) of all public tables
app.get('/api/urednik/backup/database', async (req, res) => {
    try {
        const _ownerPerms = await requireOwner(req, res);
        if (!_ownerPerms) return;

        const poolObj = await poolPromise;
        await ensureBekapLogTable(poolObj);

        const tablesRes = await poolObj.request().query(`
            SELECT tablename
            FROM pg_tables
            WHERE schemaname = 'public' AND tablename != 'session'
            ORDER BY tablename
        `);
        const tableNames = (tablesRes.recordset || []).map(r => r.tablename);

        const filename = `karta-baza-${formatBackupFilenameTimestamp()}.json.gz`;
        res.setHeader('Content-Type', 'application/gzip');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.setHeader('Cache-Control', 'no-store');

        const gzip = zlib.createGzip({ level: 6 });
        gzip.pipe(res);

        const writeChunk = (str) => new Promise((resolve, reject) => {
            if (gzip.write(str)) {
                resolve();
            } else {
                gzip.once('drain', resolve);
                gzip.once('error', reject);
            }
        });

        await writeChunk(`{"exported_at":${JSON.stringify(new Date().toISOString())},"tables":{`);

        for (let i = 0; i < tableNames.length; i++) {
            const tbl = tableNames[i];
            if (!/^[a-zA-Z0-9_]+$/.test(tbl)) continue;
            const prefix = i > 0 ? ',' : '';
            await writeChunk(`${prefix}${JSON.stringify(tbl)}:[`);

            const rowsRes = await pool.query(`SELECT * FROM "${tbl}"`);
            const rows = rowsRes.rows || rowsRes.recordset || [];
            for (let j = 0; j < rows.length; j++) {
                const rowPrefix = j > 0 ? ',' : '';
                await writeChunk(`${rowPrefix}${JSON.stringify(rows[j])}`);
            }
            await writeChunk(']');
        }

        await writeChunk('}}');
        gzip.end();

        res.on('finish', async () => {
            try {
                await poolObj.request()
                    .input('userId', sql.Int, req.session.user.id)
                    .input('tip', sql.NVarChar, 'baza')
                    .input('napomena', sql.NVarChar, filename)
                    .query('INSERT INTO bekap_log (korisnik_id, tip, napomena) VALUES (@userId, @tip, @napomena)');
            } catch (logErr) {
                console.error('Error logging database backup:', logErr);
            }
        });
    } catch (err) {
        console.error('Error streaming database backup:', err);
        if (!res.headersSent) {
            res.status(500).json({ error: 'Грешка при креирању бекапа базе' });
        } else {
            res.end();
        }
    }
});

// GET /api/urednik/backup/files - Stream ZIP backup of uploads/ (delta by default, or ?mode=full)
app.get('/api/urednik/backup/files', async (req, res) => {
    try {
        const _ownerPerms = await requireOwner(req, res);
        if (!_ownerPerms) return;

        const mode = req.query.mode === 'full' ? 'full' : 'delta';
        const poolObj = await poolPromise;
        await ensureBekapLogTable(poolObj);

        let sinceDate = null;
        if (mode === 'delta') {
            const lastRes = await poolObj.request().query(
                "SELECT created_at FROM bekap_log WHERE tip = 'fajlovi' ORDER BY created_at DESC LIMIT 1"
            );
            sinceDate = lastRes.recordset[0] ? lastRes.recordset[0].created_at : null;
        }

        const uploadsRoot = path.join(__dirname, 'uploads');
        const { files, totalSize } = collectUploadFiles(uploadsRoot, sinceDate);

        if (files.length === 0) {
            return res.status(404).json({ error: 'Нема нових фајлова од последњег бекапа.' });
        }

        const effectiveMode = (mode === 'delta' && sinceDate) ? 'delta' : 'full';
        const filename = `karta-fajlovi-${effectiveMode}-${formatBackupFilenameTimestamp()}.zip`;

        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.setHeader('Cache-Control', 'no-store');

        // store: true avoids re-compressing already-compressed PDF/JPG/PNG -> minimal RAM & CPU
        const archive = typeof archiver === 'function'
            ? archiver('zip', { store: true })
            : new archiver.ZipArchive({ store: true });
        archive.on('error', (err) => {
            console.error('Archive error:', err);
            if (!res.headersSent) {
                res.status(500).json({ error: 'Грешка при паковању фајлова' });
            } else {
                res.end();
            }
        });

        archive.pipe(res);

        const manifest = {
            exported_at: new Date().toISOString(),
            mode: effectiveMode,
            since: sinceDate || null,
            file_count: files.length,
            total_size_bytes: totalSize,
            files: files.map(f => ({ path: f.relPath, size: f.size, mtime: f.mtime }))
        };
        archive.append(JSON.stringify(manifest, null, 2), { name: 'manifest.json' });

        for (const f of files) {
            archive.file(f.fullPath, { name: f.relPath });
        }

        res.on('finish', async () => {
            try {
                await poolObj.request()
                    .input('userId', sql.Int, req.session.user.id)
                    .input('tip', sql.NVarChar, 'fajlovi')
                    .input('napomena', sql.NVarChar, `${filename} (${files.length})`)
                    .query('INSERT INTO bekap_log (korisnik_id, tip, napomena) VALUES (@userId, @tip, @napomena)');
            } catch (logErr) {
                console.error('Error logging files backup:', logErr);
            }
        });

        await archive.finalize();
    } catch (err) {
        console.error('Error streaming files backup:', err);
        if (!res.headersSent) {
            res.status(500).json({ error: 'Грешка при креирању бекапа фајлова' });
        } else {
            res.end();
        }
    }
});

// POST /api/urednik/backup/mark - Record a completed backup timestamp manually
app.post('/api/urednik/backup/mark', async (req, res) => {
    try {
        const _ownerPerms = await requireOwner(req, res);
        if (!_ownerPerms) return;

        const tip = req.body && req.body.tip === 'fajlovi' ? 'fajlovi' : 'baza';
        const napomena = req.body && req.body.napomena ? String(req.body.napomena).trim().slice(0, 255) : null;
        const poolObj = await poolPromise;
        await ensureBekapLogTable(poolObj);

        const result = await poolObj.request()
            .input('userId', sql.Int, req.session.user.id)
            .input('tip', sql.NVarChar, tip)
            .input('napomena', sql.NVarChar, napomena)
            .query(`
                INSERT INTO bekap_log (korisnik_id, tip, napomena)
                VALUES (@userId, @tip, @napomena)
                RETURNING id, created_at, tip, napomena
            `);

        res.json({
            success: true,
            message: 'Бекап је евидентиран',
            backup: result.recordset[0]
        });
    } catch (err) {
        console.error('Error marking backup:', err);
        res.status(500).json({ error: 'Грешка при евидентирању бекапа' });
    }
});

// ============================================
// Urednik (Editor) API Routes - Counter Sync
// ============================================


// POST /api/urednik/sync-counters - Manually trigger counter synchronization
app.post('/api/urednik/sync-counters', async (req, res) => {
    try {
        const _ownerPerms = await requireOwner(req, res);
        if (!_ownerPerms) return;

        const pool = await poolPromise;

        // Get all users
        const usersResult = await pool.request().query('SELECT id, korisnik FROM korisnik');
        const users = usersResult.recordset;

        // Get all themes to know which Table_X to check
        const themesResult = await pool.request().query('SELECT id FROM teme');
        const themes = themesResult.recordset;

        let updatedCount = 0;

        for (const user of users) {
            // a. Count Zapisi
            const zapisiResult = await pool.request()
                .input('userId', sql.Int, user.id)
                .query("SELECT COUNT(*) as count FROM zapisi WHERE korisnik_id = @userId AND stanje IN ('0', '1')");
            const zapisiCount = parseInt(zapisiResult.recordset[0].count, 10) || 0;

            // b. Count Dogadjaji
            const dogadjajiResult = await pool.request()
                .input('userId', sql.Int, user.id)
                .query("SELECT COUNT(*) as count FROM dogadjaji WHERE korisnik_id = @userId AND stanje IN ('0', '1')");
            const dogadjajiCount = parseInt(dogadjajiResult.recordset[0].count, 10) || 0;

            // c. Count Stavki (Iterate through all Table_X)
            let stavkiCount = 0;
            for (const theme of themes) {
                const tableName = `Table_${theme.id}`;
                try {
                    const stavkiResult = await pool.request()
                        .input('userId', sql.Int, user.id)
                        .query(`SELECT COUNT(*) as count FROM ${tableName} WHERE dodao = @userId AND stanje IN ('0', '1')`);
                    stavkiCount += parseInt(stavkiResult.recordset[0].count, 10) || 0;
                } catch (err) {
                    // Table might not exist yet for new themes
                }
            }

            // d. Update korisnik table
            await pool.request()
                .input('userId', sql.Int, user.id)
                .input('stavki', sql.Int, stavkiCount)
                .input('zapisi', sql.Int, zapisiCount)
                .input('dogadjaji', sql.Int, dogadjajiCount)
                .query(`
                    UPDATE korisnik 
                    SET brojac_stavki = @stavki, 
                        brojac_zapisa = @zapisi, 
                        brojac_dogadjaja = @dogadjaji 
                    WHERE id = @userId
                `);

            updatedCount++;
        }

        res.json({
            success: true,
            message: `Бројачи синхронизовани за ${updatedCount} корисника`
        });

    } catch (err) {
        console.error('Error syncing counters:', err);
        res.status(500).json({ error: 'Грешка при синхронизацији бројача' });
    }
});

// POST /api/urednik/teme/toggle-lock - Toggle theme lock status
app.post('/api/urednik/teme/toggle-lock', async (req, res) => {
    try {
        const _ownerPerms = await requireOwner(req, res);
        if (!_ownerPerms) return;

        const { tema_id } = req.body;

        if (!tema_id) {
            return res.status(400).json({ error: 'ID теме је обавезан' });
        }

        const pool = await poolPromise;

        // Get current lock status
        const currentResult = await pool.request()
            .input('tema_id', sql.Int, tema_id)
            .query('SELECT zakljucano FROM teme WHERE id = @tema_id');

        if (currentResult.recordset.length === 0) {
            return res.status(404).json({ error: 'Тема није пронађена' });
        }

        const currentStatus = currentResult.recordset[0].zakljucano;
        const newStatus = !currentStatus; // Toggle

        // Update the lock status
        await pool.request()
            .input('tema_id', sql.Int, tema_id)
            .input('zakljucano', sql.Bit, newStatus ? true : false)
            .query('UPDATE teme SET zakljucano = @zakljucano WHERE id = @tema_id');

        res.json({
            success: true,
            zakljucano: newStatus
        });

    } catch (err) {
        console.error('Error toggling theme lock:', err);
        res.status(500).json({ error: 'Грешка при измјени статуса закључавања' });
    }
});

// POST /api/urednik/teme/update-oznake (Update vaznost / aktuelnost flags 0-2)
app.post('/api/urednik/teme/update-oznake', async (req, res) => {
    try {
        const _ownerPerms = await requireOwner(req, res);
        if (!_ownerPerms) return;

        const { tema_id, vaznost, aktuelnost } = req.body;
        if (!tema_id) {
            return res.status(400).json({ error: 'ID теме је обавезан' });
        }

        const pool = await poolPromise;
        const existing = await pool.request()
            .input('tema_id', sql.Int, tema_id)
            .query('SELECT COALESCE(vaznost, 0) AS vaznost, COALESCE(aktuelnost, 0) AS aktuelnost FROM teme WHERE id = @tema_id');

        if (existing.recordset.length === 0) {
            return res.status(404).json({ error: 'Тема није пронађена' });
        }

        const nextVaznost = (vaznost !== undefined && vaznost !== null)
            ? Math.max(0, Math.min(2, parseInt(vaznost, 10) || 0))
            : existing.recordset[0].vaznost;
        const nextAktuelnost = (aktuelnost !== undefined && aktuelnost !== null)
            ? Math.max(0, Math.min(2, parseInt(aktuelnost, 10) || 0))
            : existing.recordset[0].aktuelnost;

        await pool.request()
            .input('tema_id', sql.Int, tema_id)
            .input('vaznost', sql.Int, nextVaznost)
            .input('aktuelnost', sql.Int, nextAktuelnost)
            .query('UPDATE teme SET vaznost = @vaznost, aktuelnost = @aktuelnost WHERE id = @tema_id');

        res.json({
            success: true,
            vaznost: nextVaznost,
            aktuelnost: nextAktuelnost
        });
    } catch (err) {
        console.error('Error updating theme flags:', err);
        res.status(500).json({ error: 'Грешка при измјени ознака теме' });
    }
});

// ============================================
// Urednik Theme Management & Icons API Routes
// ============================================

const themeIconUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 500 * 1024 }, // 500 KB max per icon
    fileFilter: (req, file, cb) => {
        const allowed = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
        if (allowed.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error('Дозвољени формати иконице су PNG, JPG, WebP или GIF.'));
        }
    }
});

function isUrednikUser(req) {
    return !!(req.session && req.session.user && isOwnerValue(req.session.user.urednik));
}

function resolveThemeIconInfo(temaId, redosled) {
    const uploadPath = path.join(__dirname, 'uploads', 'ikone', String(temaId), `${redosled}.png`);
    if (fs.existsSync(uploadPath)) {
        const stat = fs.statSync(uploadPath);
        return { exists: true, url: `ikone/${temaId}/${redosled}.png?v=${Math.floor(stat.mtimeMs)}` };
    }
    const staticPath = path.join(__dirname, 'ikone', String(temaId), `${redosled}.png`);
    if (fs.existsSync(staticPath)) {
        const stat = fs.statSync(staticPath);
        return { exists: true, url: `ikone/${temaId}/${redosled}.png?v=${Math.floor(stat.mtimeMs)}` };
    }
    return { exists: false, url: null };
}

function sanitizeThemeOptionList(arr, maxLen = 99) {
    if (!Array.isArray(arr)) return [];
    const cleaned = [];
    for (const item of arr) {
        const val = String(item || '').trim();
        if (val.length > 0) {
            cleaned.push(val.slice(0, 100));
        }
        if (cleaned.length >= maxLen) break;
    }
    return cleaned;
}

// GET /api/urednik/ikone - List available existing icons for the gallery picker
app.get('/api/urednik/ikone', async (req, res) => {
    try {
        if (!req.session.user) {
            return res.status(401).json({ error: 'Морате бити пријављени' });
        }
        if (!isUrednikUser(req)) {
            return res.status(403).json({ error: 'Немате дозволу' });
        }

        const iconMap = new Map();
        const scanDir = (baseDir, isUpload) => {
            if (!fs.existsSync(baseDir)) return;
            const entries = fs.readdirSync(baseDir, { withFileTypes: true });
            for (const entry of entries) {
                if (entry.isDirectory()) {
                    if (entry.name.toLowerCase() === 'staro' || entry.name.startsWith('.')) continue;
                    const subDir = path.join(baseDir, entry.name);
                    const files = fs.readdirSync(subDir, { withFileTypes: true });
                    for (const f of files) {
                        if (!f.isFile() || !f.name.toLowerCase().endsWith('.png')) continue;
                        const relPath = `ikone/${entry.name}/${f.name}`;
                        const fullPath = path.join(subDir, f.name);
                        const stat = fs.statSync(fullPath);
                        if (isUpload || !iconMap.has(relPath)) {
                            iconMap.set(relPath, {
                                path: relPath,
                                url: `${relPath}?v=${Math.floor(stat.mtimeMs)}`,
                                group: entry.name,
                                name: f.name
                            });
                        }
                    }
                }
            }
        };

        // Scan static ikone/ first, then uploads/ikone/ so uploaded overrides win
        scanDir(path.join(__dirname, 'ikone'), false);
        scanDir(path.join(__dirname, 'uploads', 'ikone'), true);

        const icons = Array.from(iconMap.values()).sort((a, b) => {
            // Put uploaded library icons ('biblioteka') first
            if (a.group === 'biblioteka' && b.group !== 'biblioteka') return -1;
            if (b.group === 'biblioteka' && a.group !== 'biblioteka') return 1;
            const gA = parseInt(a.group, 10);
            const gB = parseInt(b.group, 10);
            if (!isNaN(gA) && !isNaN(gB) && gA !== gB) return gA - gB;
            if (a.group !== b.group) return a.group.localeCompare(b.group);
            return a.name.localeCompare(b.name, undefined, { numeric: true });
        });

        res.json({ icons });
    } catch (err) {
        console.error('Error listing icons:', err);
        res.status(500).json({ error: 'Грешка при учитавању галерије иконица' });
    }
});

// POST /api/urednik/ikone/upload - Bulk upload new icons into the shared icon library (uploads/ikone/biblioteka)
app.post('/api/urednik/ikone/upload', (req, res, next) => {
    themeIconUpload.array('ikone', 30)(req, res, (err) => {
        if (err) {
            return res.status(400).json({ error: err.message || 'Грешка при отпремању иконица' });
        }
        next();
    });
}, async (req, res) => {
    try {
        if (!req.session.user) {
            return res.status(401).json({ error: 'Морате бити пријављени' });
        }
        if (!isUrednikUser(req)) {
            return res.status(403).json({ error: 'Немате дозволу' });
        }

        const files = req.files || [];
        if (files.length === 0) {
            return res.status(400).json({ error: 'Није изабрана ниједна иконица.' });
        }

        const libDir = path.join(__dirname, 'uploads', 'ikone', 'biblioteka');
        fs.mkdirSync(libDir, { recursive: true });

        const uploaded = [];
        for (const file of files) {
            const base = path.basename(file.originalname || 'ikona', path.extname(file.originalname || ''))
                .replace(/[^a-zA-Z0-9_\-]/g, '_')
                .replace(/_+/g, '_')
                .replace(/^_|_$/g, '')
                .slice(0, 40) || 'ikona';

            let fileName = `${base}.png`;
            let counter = 1;
            while (fs.existsSync(path.join(libDir, fileName))) {
                fileName = `${base}_${counter}.png`;
                counter++;
            }

            fs.writeFileSync(path.join(libDir, fileName), file.buffer);
            uploaded.push({
                path: `ikone/biblioteka/${fileName}`,
                url: `ikone/biblioteka/${fileName}?v=${Date.now()}`,
                group: 'biblioteka',
                name: fileName
            });
        }

        res.json({ success: true, uploaded });
    } catch (err) {
        console.error('Error uploading library icons:', err);
        res.status(500).json({ error: 'Грешка при чувању иконица у библиотеку' });
    }
});

// DELETE /api/urednik/ikone/biblioteka/:filename - Remove an icon from the shared library
app.delete('/api/urednik/ikone/biblioteka/:filename', async (req, res) => {
    try {
        if (!req.session.user) {
            return res.status(401).json({ error: 'Морате бити пријављени' });
        }
        if (!isUrednikUser(req)) {
            return res.status(403).json({ error: 'Немате дозволу' });
        }

        const filename = String(req.params.filename || '').trim();
        if (!/^[a-zA-Z0-9_\-]+\.png$/i.test(filename)) {
            return res.status(400).json({ error: 'Неисправан назив фајла иконице' });
        }

        const targetFile = path.join(__dirname, 'uploads', 'ikone', 'biblioteka', filename);
        if (fs.existsSync(targetFile)) {
            fs.unlinkSync(targetFile);
        }
        res.json({ success: true });
    } catch (err) {
        console.error('Error deleting library icon:', err);
        res.status(500).json({ error: 'Грешка при брисању иконице' });
    }
});

// GET /api/urednik/teme/:id - Get full theme metadata, options, counts, and icon status
app.get('/api/urednik/teme/:id', async (req, res) => {
    try {
        if (!req.session.user) {
            return res.status(401).json({ error: 'Морате бити пријављени' });
        }
        if (!isUrednikUser(req)) {
            return res.status(403).json({ error: 'Немате дозволу' });
        }

        const { id } = req.params;
        if (!/^\d+$/.test(id)) {
            return res.status(400).json({ error: 'Неисправан ID теме' });
        }
        const temaId = parseInt(id, 10);

        const pool = await poolPromise;
        const themeRes = await pool.request()
            .input('id', sql.Int, temaId)
            .query('SELECT id, naziv, opis, zakljucano, COALESCE(koristi_broj, FALSE) AS koristi_broj FROM teme WHERE id = @id');

        if (themeRes.recordset.length === 0) {
            return res.status(404).json({ error: 'Тема није пронађена' });
        }

        const theme = themeRes.recordset[0];
        const optRes = await pool.request()
            .input('tema_id', sql.Int, temaId)
            .query('SELECT tip, redosled, vrednost FROM teme_opcije WHERE tema_id = @tema_id ORDER BY tip, redosled');

        const options = { razred: [], vrsta: [], podvrsta: [] };
        optRes.recordset.forEach(row => {
            if (options[row.tip]) {
                options[row.tip].push(row.vrednost);
            }
        });

        let stavkiCount = 0;
        try {
            const countRes = await pool.request().query(`SELECT COUNT(*) AS count FROM "table_${temaId}"`);
            stavkiCount = parseInt(countRes.recordset[0]?.count, 10) || 0;
        } catch (e) {
            console.warn(`Could not count rows in table_${temaId}:`, e.message);
        }

        let zapisiCount = 0;
        try {
            const zRes = await pool.request()
                .input('tema_id', sql.Int, temaId)
                .query('SELECT COUNT(*) AS count FROM zapisi WHERE tema_id = @tema_id');
            zapisiCount = parseInt(zRes.recordset[0]?.count, 10) || 0;
        } catch (e) {
            console.warn(`Could not count zapisi for tema ${temaId}:`, e.message);
        }

        const icons = options.razred.map((_, idx) => resolveThemeIconInfo(temaId, idx));

        res.json({
            theme: {
                id: theme.id,
                naziv: theme.naziv,
                opis: theme.opis || '',
                zakljucano: theme.zakljucano === 1 || theme.zakljucano === true,
                koristi_broj: Boolean(theme.koristi_broj)
            },
            options,
            stavkiCount,
            zapisiCount,
            icons
        });
    } catch (err) {
        console.error('Error fetching theme details for urednik:', err);
        res.status(500).json({ error: 'Грешка при учитавању теме' });
    }
});

// POST /api/urednik/teme - Create a new theme (locked by default) + dynamic table_<id>
app.post('/api/urednik/teme', async (req, res) => {
    let transaction = null;
    try {
        if (!req.session.user) {
            return res.status(401).json({ error: 'Морате бити пријављени' });
        }
        if (!isUrednikUser(req)) {
            return res.status(403).json({ error: 'Немате дозволу' });
        }

        const naziv = String(req.body.naziv || '').trim();
        const opis = String(req.body.opis || '').trim();
        const koristiBroj = req.body.koristi_broj === true || req.body.koristi_broj === 'true' || req.body.koristi_broj === 1;
        const razred = sanitizeThemeOptionList(req.body.razred);
        const vrsta = sanitizeThemeOptionList(req.body.vrsta);
        const podvrsta = sanitizeThemeOptionList(req.body.podvrsta);

        if (!naziv) {
            return res.status(400).json({ error: 'Назив теме је обавезан.' });
        }
        if (naziv.length > 100) {
            return res.status(400).json({ error: 'Назив теме може имати највише 100 карактера.' });
        }
        if (razred.length === 0) {
            return res.status(400).json({ error: 'Морате унијети бар једну вриједност за разред.' });
        }

        const pool = await poolPromise;

        // Check duplicate name
        const dupCheck = await pool.request()
            .input('naziv', sql.NVarChar, naziv)
            .query('SELECT id FROM teme WHERE LOWER(naziv) = LOWER(@naziv)');
        if (dupCheck.recordset.length > 0) {
            return res.status(409).json({ error: 'Тема са овим називом већ постоји.' });
        }

        transaction = new sql.Transaction(pool);
        await transaction.begin();

        // Sync sequences safely before inserting
        await new sql.Request(transaction).query(
            "SELECT setval(pg_get_serial_sequence('teme', 'id'), COALESCE((SELECT MAX(id) FROM teme), 1), true)"
        );

        const insertRes = await new sql.Request(transaction)
            .input('naziv', sql.NVarChar, naziv)
            .input('opis', sql.Text, opis)
            .input('zakljucano', sql.Bit, true)
            .input('koristi_broj', sql.Bit, koristiBroj)
            .query('INSERT INTO teme (naziv, opis, zakljucano, koristi_broj) VALUES (@naziv, @opis, @zakljucano, @koristi_broj) RETURNING id');

        const newId = insertRes.recordset[0].id;

        // Create theme table with identical schema to existing table_X tables (including bbox columns, broj & index)
        await new sql.Request(transaction).query(`
            CREATE TABLE "table_${newId}" (
                "id" SERIAL PRIMARY KEY,
                "vrsta" VARCHAR(2),
                "podvrsta" VARCHAR(2),
                "razred" VARCHAR(2),
                "prostorno" TEXT,
                "prostorno2" TEXT,
                "tp" VARCHAR(2),
                "vrijeme0" TIMESTAMP WITH TIME ZONE,
                "vrijeme1" TIMESTAMP WITH TIME ZONE,
                "tv" VARCHAR(2),
                "opis" VARCHAR(255),
                "izvor" VARCHAR(255),
                "dodao" INTEGER,
                "dodao_vrijeme" TIMESTAMP WITH TIME ZONE,
                "odobrio" INTEGER,
                "odobrio_vrijeme" TIMESTAMP WITH TIME ZONE,
                "tacke" TEXT,
                "tacke0" VARCHAR(4000),
                "zapis" INTEGER,
                "stanje" VARCHAR(2),
                "izmjenio" INTEGER,
                "izmjenio_vrijeme" TIMESTAMP WITH TIME ZONE,
                "min_lat" DOUBLE PRECISION,
                "max_lat" DOUBLE PRECISION,
                "min_lng" DOUBLE PRECISION,
                "max_lng" DOUBLE PRECISION,
                "broj" INTEGER NOT NULL DEFAULT 1
            )
        `);
        await new sql.Request(transaction).query(`
            CREATE INDEX IF NOT EXISTS "idx_table_${newId}_bbox_approved"
                ON "table_${newId}" (min_lat, max_lat, min_lng, max_lng)
                WHERE stanje = '1'
        `);

        const insertOptions = async (tip, list) => {
            for (let i = 0; i < list.length; i++) {
                await new sql.Request(transaction)
                    .input('tema_id', sql.Int, newId)
                    .input('tip', sql.NVarChar, tip)
                    .input('redosled', sql.Int, i)
                    .input('vrednost', sql.NVarChar, list[i])
                    .query('INSERT INTO teme_opcije (tema_id, tip, redosled, vrednost) VALUES (@tema_id, @tip, @redosled, @vrednost)');
            }
        };

        await insertOptions('razred', razred);
        await insertOptions('vrsta', vrsta);
        await insertOptions('podvrsta', podvrsta);

        await transaction.commit();
        transaction = null;

        res.json({
            success: true,
            id: newId,
            theme: { id: newId, naziv, opis, zakljucano: true }
        });
    } catch (err) {
        if (transaction) {
            await transaction.rollback();
        }
        console.error('Error creating new theme:', err);
        res.status(500).json({ error: 'Грешка при креирању нове теме' });
    }
});

// PUT /api/urednik/teme/:id - Update theme metadata and options
app.put('/api/urednik/teme/:id', async (req, res) => {
    let transaction = null;
    try {
        if (!req.session.user) {
            return res.status(401).json({ error: 'Морате бити пријављени' });
        }
        if (!isUrednikUser(req)) {
            return res.status(403).json({ error: 'Немате дозволу' });
        }

        const { id } = req.params;
        if (!/^\d+$/.test(id)) {
            return res.status(400).json({ error: 'Неисправан ID теме' });
        }
        const temaId = parseInt(id, 10);

        const naziv = String(req.body.naziv || '').trim();
        const opis = String(req.body.opis || '').trim();
        const koristiBroj = req.body.koristi_broj === true || req.body.koristi_broj === 'true' || req.body.koristi_broj === 1;
        const razred = sanitizeThemeOptionList(req.body.razred);
        const vrsta = sanitizeThemeOptionList(req.body.vrsta);
        const podvrsta = sanitizeThemeOptionList(req.body.podvrsta);
        const razredIconMap = Array.isArray(req.body.razredIconMap) ? req.body.razredIconMap : null;

        if (!naziv) {
            return res.status(400).json({ error: 'Назив теме је обавезан.' });
        }
        if (naziv.length > 100) {
            return res.status(400).json({ error: 'Назив теме може имати највише 100 карактера.' });
        }
        if (razred.length === 0) {
            return res.status(400).json({ error: 'Морате унијети бар једну вриједност за разред.' });
        }

        const pool = await poolPromise;

        const existingRes = await pool.request()
            .input('id', sql.Int, temaId)
            .query('SELECT id FROM teme WHERE id = @id');
        if (existingRes.recordset.length === 0) {
            return res.status(404).json({ error: 'Тема није пронађена' });
        }

        // Check duplicate name among other themes
        const dupCheck = await pool.request()
            .input('naziv', sql.NVarChar, naziv)
            .input('id', sql.Int, temaId)
            .query('SELECT id FROM teme WHERE LOWER(naziv) = LOWER(@naziv) AND id <> @id');
        if (dupCheck.recordset.length > 0) {
            return res.status(409).json({ error: 'Друга тема са овим називом већ постоји.' });
        }

        // Check if table already has data
        let stavkiCount = 0;
        try {
            const countRes = await pool.request().query(`SELECT COUNT(*) AS count FROM "table_${temaId}"`);
            stavkiCount = parseInt(countRes.recordset[0]?.count, 10) || 0;
        } catch (e) {
            stavkiCount = 0;
        }

        if (stavkiCount > 0) {
            const curOptsRes = await pool.request()
                .input('tema_id', sql.Int, temaId)
                .query('SELECT tip, COUNT(*) AS cnt FROM teme_opcije WHERE tema_id = @tema_id GROUP BY tip');
            const curCounts = { razred: 0, vrsta: 0, podvrsta: 0 };
            curOptsRes.recordset.forEach(r => {
                if (curCounts[r.tip] !== undefined) curCounts[r.tip] = parseInt(r.cnt, 10) || 0;
            });

            if (razred.length < curCounts.razred || vrsta.length < curCounts.vrsta || podvrsta.length < curCounts.podvrsta) {
                return res.status(400).json({
                    error: 'Тема већ има унесених ставки — није дозвољено брисање постојећих опција (дозвољено је преименовање и додавање нових на крај).'
                });
            }
        }

        transaction = new sql.Transaction(pool);
        await transaction.begin();

        await new sql.Request(transaction)
            .input('id', sql.Int, temaId)
            .input('naziv', sql.NVarChar, naziv)
            .input('opis', sql.Text, opis)
            .input('koristi_broj', sql.Bit, req.body.koristi_broj === true || req.body.koristi_broj === 'true' || req.body.koristi_broj === 1)
            .query('UPDATE teme SET naziv = @naziv, opis = @opis, koristi_broj = @koristi_broj WHERE id = @id');

        // Preserve existing option colors before replacing teme_opcije rows
        const existingColorsRes = await new sql.Request(transaction)
            .input('tema_id', sql.Int, temaId)
            .query('SELECT tip, redosled, vrednost, boja FROM teme_opcije WHERE tema_id = @tema_id');
        const colorByName = new Map();
        const colorByIdx = new Map();
        existingColorsRes.recordset.forEach(r => {
            if (r.boja) {
                colorByName.set(`${r.tip}:${r.vrednost}`, r.boja);
                colorByIdx.set(`${r.tip}:${r.redosled}`, r.boja);
            }
        });
        const explicitColors = {
            razred: Array.isArray(req.body.razred_boje) ? req.body.razred_boje : null,
            vrsta: Array.isArray(req.body.vrsta_boje) ? req.body.vrsta_boje : null,
            podvrsta: Array.isArray(req.body.podvrsta_boje) ? req.body.podvrsta_boje : null
        };

        await new sql.Request(transaction)
            .input('tema_id', sql.Int, temaId)
            .query('DELETE FROM teme_opcije WHERE tema_id = @tema_id');

        const insertOptions = async (tip, list) => {
            for (let i = 0; i < list.length; i++) {
                const rawExplicit = explicitColors[tip] && explicitColors[tip][i] ? String(explicitColors[tip][i]).trim() : '';
                const validExplicit = /^#[0-9a-fA-F]{3,8}$/.test(rawExplicit) ? rawExplicit : null;
                const preserved = validExplicit || colorByName.get(`${tip}:${list[i]}`) || colorByIdx.get(`${tip}:${i}`) || null;
                await new sql.Request(transaction)
                    .input('tema_id', sql.Int, temaId)
                    .input('tip', sql.NVarChar, tip)
                    .input('redosled', sql.Int, i)
                    .input('vrednost', sql.NVarChar, list[i])
                    .input('boja', sql.NVarChar, preserved)
                    .query('INSERT INTO teme_opcije (tema_id, tip, redosled, vrednost, boja) VALUES (@tema_id, @tip, @redosled, @vrednost, @boja)');
            }
        };

        await insertOptions('razred', razred);
        await insertOptions('vrsta', vrsta);
        await insertOptions('podvrsta', podvrsta);

        await transaction.commit();
        transaction = null;

        // If theme is empty and razred rows were reordered/deleted, remap existing icon files safely
        if (stavkiCount === 0 && razredIconMap && razredIconMap.length === razred.length) {
            const uploadThemeDir = path.join(__dirname, 'uploads', 'ikone', String(temaId));
            const staticThemeDir = path.join(__dirname, 'ikone', String(temaId));
            const needsRemap = razredIconMap.some((oldIdx, newIdx) => oldIdx !== newIdx);
            if (needsRemap && (fs.existsSync(uploadThemeDir) || fs.existsSync(staticThemeDir))) {
                const stagedBuffers = new Map();
                for (let newIdx = 0; newIdx < razredIconMap.length; newIdx++) {
                    const oldIdx = razredIconMap[newIdx];
                    if (oldIdx === null || oldIdx === undefined || !Number.isInteger(oldIdx) || oldIdx < 0) continue;
                    const upSrc = path.join(uploadThemeDir, `${oldIdx}.png`);
                    const stSrc = path.join(staticThemeDir, `${oldIdx}.png`);
                    if (fs.existsSync(upSrc)) {
                        stagedBuffers.set(newIdx, fs.readFileSync(upSrc));
                    } else if (fs.existsSync(stSrc)) {
                        stagedBuffers.set(newIdx, fs.readFileSync(stSrc));
                    }
                }
                fs.mkdirSync(uploadThemeDir, { recursive: true });
                // Remove old numbered PNGs in uploads/ikone/<temaId>
                const existingFiles = fs.readdirSync(uploadThemeDir);
                for (const f of existingFiles) {
                    if (/^\d+\.png$/.test(f)) {
                        fs.unlinkSync(path.join(uploadThemeDir, f));
                    }
                }
                for (const [newIdx, buf] of stagedBuffers.entries()) {
                    fs.writeFileSync(path.join(uploadThemeDir, `${newIdx}.png`), buf);
                }
            }
        }

        invalidateThemeSearchCaches(temaId);

        res.json({ success: true, id: temaId });
    } catch (err) {
        if (transaction) {
            await transaction.rollback();
        }
        console.error('Error updating theme:', err);
        res.status(500).json({ error: 'Грешка при измјени теме' });
    }
});

// DELETE /api/urednik/teme/:id - Delete an empty, locked theme
app.delete('/api/urednik/teme/:id', async (req, res) => {
    let transaction = null;
    try {
        if (!req.session.user) {
            return res.status(401).json({ error: 'Морате бити пријављени' });
        }
        if (!isUrednikUser(req)) {
            return res.status(403).json({ error: 'Немате дозволу' });
        }

        const { id } = req.params;
        if (!/^\d+$/.test(id)) {
            return res.status(400).json({ error: 'Неисправан ID теме' });
        }
        const temaId = parseInt(id, 10);

        const pool = await poolPromise;
        const themeRes = await pool.request()
            .input('id', sql.Int, temaId)
            .query('SELECT id, zakljucano FROM teme WHERE id = @id');

        if (themeRes.recordset.length === 0) {
            return res.status(404).json({ error: 'Тема није пронађена' });
        }

        const isLocked = themeRes.recordset[0].zakljucano === 1 || themeRes.recordset[0].zakljucano === true;
        if (!isLocked) {
            return res.status(400).json({ error: 'Само закључана тема може бити обрисана.' });
        }

        let stavkiCount = 0;
        try {
            const cRes = await pool.request().query(`SELECT COUNT(*) AS count FROM "table_${temaId}"`);
            stavkiCount = parseInt(cRes.recordset[0]?.count, 10) || 0;
        } catch (e) {
            stavkiCount = 0;
        }
        if (stavkiCount > 0) {
            return res.status(400).json({ error: `Тема има ${stavkiCount} ставки и не може бити обрисана.` });
        }

        const zRes = await pool.request()
            .input('tema_id', sql.Int, temaId)
            .query('SELECT COUNT(*) AS count FROM zapisi WHERE tema_id = @tema_id');
        const zapisiCount = parseInt(zRes.recordset[0]?.count, 10) || 0;
        if (zapisiCount > 0) {
            return res.status(400).json({ error: `Тема има ${zapisiCount} записа и не може бити обрисана.` });
        }

        transaction = new sql.Transaction(pool);
        await transaction.begin();

        await new sql.Request(transaction)
            .input('tema_id', sql.Int, temaId)
            .query('DELETE FROM teme_opcije WHERE tema_id = @tema_id');

        await new sql.Request(transaction)
            .input('id', sql.Int, temaId)
            .query('DELETE FROM teme WHERE id = @id');

        await new sql.Request(transaction)
            .query(`DROP TABLE IF EXISTS "table_${temaId}"`);

        await transaction.commit();
        transaction = null;

        // Clean up uploaded icons folder for this theme
        const uploadThemeDir = path.join(__dirname, 'uploads', 'ikone', String(temaId));
        if (fs.existsSync(uploadThemeDir)) {
            fs.rmSync(uploadThemeDir, { recursive: true, force: true });
        }

        res.json({ success: true });
    } catch (err) {
        if (transaction) {
            await transaction.rollback();
        }
        console.error('Error deleting theme:', err);
        res.status(500).json({ error: 'Грешка при брисању теме' });
    }
});

// POST /api/urednik/teme/:id/ikona/:redosled - Upload or copy icon from gallery for a razred
app.post('/api/urednik/teme/:id/ikona/:redosled', (req, res, next) => {
    const ct = req.headers['content-type'] || '';
    if (ct.includes('multipart/form-data')) {
        themeIconUpload.single('ikona')(req, res, (err) => {
            if (err) {
                return res.status(400).json({ error: err.message || 'Грешка при отпремању иконице' });
            }
            next();
        });
    } else {
        next();
    }
}, async (req, res) => {
    try {
        if (!req.session.user) {
            return res.status(401).json({ error: 'Морате бити пријављени' });
        }
        if (!isUrednikUser(req)) {
            return res.status(403).json({ error: 'Немате дозволу' });
        }

        const { id, redosled } = req.params;
        if (!/^\d+$/.test(id) || !/^\d+$/.test(redosled) || parseInt(redosled, 10) > 99) {
            return res.status(400).json({ error: 'Неисправни параметри иконице' });
        }
        const temaId = parseInt(id, 10);
        const idx = parseInt(redosled, 10);

        const pool = await poolPromise;
        const themeCheck = await pool.request()
            .input('id', sql.Int, temaId)
            .query('SELECT id FROM teme WHERE id = @id');
        if (themeCheck.recordset.length === 0) {
            return res.status(404).json({ error: 'Тема није пронађена' });
        }

        const targetDir = path.join(__dirname, 'uploads', 'ikone', String(temaId));
        fs.mkdirSync(targetDir, { recursive: true });
        const targetFile = path.join(targetDir, `${idx}.png`);

        if (req.file && req.file.buffer) {
            fs.writeFileSync(targetFile, req.file.buffer);
        } else if (req.body && req.body.sourcePath) {
            const sourcePath = String(req.body.sourcePath).trim().replace(/^\/+/, '');
            if (!/^ikone\/[a-zA-Z0-9_\-\/ .()]+\.png$/i.test(sourcePath) || sourcePath.includes('..')) {
                return res.status(400).json({ error: 'Неисправна путања иконице' });
            }
            const relInsideIkone = sourcePath.replace(/^ikone\//i, '');
            const uploadCandidate = path.resolve(__dirname, 'uploads', 'ikone', relInsideIkone);
            const staticCandidate = path.resolve(__dirname, 'ikone', relInsideIkone);
            const uploadsRoot = path.resolve(__dirname, 'uploads', 'ikone');
            const staticRoot = path.resolve(__dirname, 'ikone');

            let srcFile = null;
            if (uploadCandidate.startsWith(uploadsRoot + path.sep) && fs.existsSync(uploadCandidate)) {
                srcFile = uploadCandidate;
            } else if (staticCandidate.startsWith(staticRoot + path.sep) && fs.existsSync(staticCandidate)) {
                srcFile = staticCandidate;
            }

            if (!srcFile) {
                return res.status(404).json({ error: 'Изабрана иконица није пронађена' });
            }
            fs.copyFileSync(srcFile, targetFile);
        } else {
            return res.status(400).json({ error: 'Није послата иконица' });
        }

        res.json({
            success: true,
            url: `ikone/${temaId}/${idx}.png?v=${Date.now()}`
        });
    } catch (err) {
        console.error('Error saving theme icon:', err);
        res.status(500).json({ error: 'Грешка при чувању иконице' });
    }
});

// GET /api/urednik/comments/reported - Fetch comments with unreviewed downvotes
app.get('/api/urednik/comments/reported', async (req, res) => {
    try {
        const _ownerPerms = await requireOwner(req, res);
        if (!_ownerPerms) return;

        const pool = await poolPromise;
        await ensureCommentsModerationColumn(pool);

        // Query to get reported comments with downvotes above last reviewed count
        const result = await pool.request().query(`
            SELECT 
                c.id, 
                c.content, 
                c.upvote_count, 
                c.downvote_count, 
                c.target_type, 
                c.target_id,
                c.created,
                k.slika_url AS author_picture_url,
                k.korisnik,
                k.eposta,
                k.ime,
                k.prezime,
                CASE 
                    WHEN c.target_type IN ('dogadjaj', 'dogadjaji') THEN 'догађаји'
                    ELSE t.naziv 
                END as theme_name
            FROM comments c
            LEFT JOIN teme t ON c.target_type = CAST(t.id AS VARCHAR)
            LEFT JOIN korisnik k ON c.creator = k.id
            WHERE c.downvote_count > COALESCE(c.pregledano_downvotes, 0)
            ORDER BY c.downvote_count DESC, c.created DESC
        `);

        res.set('Cache-Control', 'no-store');
        res.json({ success: true, results: result.recordset });
    } catch (err) {
        console.error('Error fetching reported comments:', err);
        res.status(500).json({ error: 'Грешка при добављању мишљења' });
    }
});

// POST /api/urednik/comments/:id/dismiss - Mark reported comment as reviewed at its current downvote count
app.post('/api/urednik/comments/:id/dismiss', async (req, res) => {
    try {
        const _ownerPerms = await requireOwner(req, res);
        if (!_ownerPerms) return;

        const { id } = req.params;
        if (!/^\d+$/.test(id)) {
            return res.status(400).json({ error: 'Неисправан ID мишљења' });
        }

        const pool = await poolPromise;
        await ensureCommentsModerationColumn(pool);

        const result = await pool.request()
            .input('id', sql.Int, parseInt(id, 10))
            .query(`
                UPDATE comments
                SET pregledano_downvotes = COALESCE(downvote_count, 0)
                WHERE id = @id
            `);

        if (result.rowsAffected[0] === 0) {
            return res.status(404).json({ error: 'Мишљење није пронађено' });
        }

        res.json({ success: true, message: 'Мишљење је означено као прегледано.' });
    } catch (err) {
        console.error('Error dismissing reported comment:', err);
        res.status(500).json({ error: 'Грешка при означавању мишљења' });
    }
});

// GET /api/config/mapbox - Provide Mapbox public tokens from environment variables
app.get('/api/config/mapbox', (req, res) => {
    res.json({
        tokenDefault: process.env.MAPBOX_TOKEN_DEFAULT || '',
        tokenClean: process.env.MAPBOX_TOKEN_CLEAN || process.env.MAPBOX_TOKEN_DEFAULT || ''
    });
});

// ============================================
// Podrska & Urednik API Routes - Uplate (Donations)
// ============================================

let podrskaTablesInitialized = false;

async function ensurePodrskaTables(pool) {
    if (podrskaTablesInitialized) return;
    await pool.request().query(`
        CREATE TABLE IF NOT EXISTS podrska_podesavanja (
            kljuc VARCHAR(100) PRIMARY KEY,
            vrednost VARCHAR(255) NOT NULL,
            azurirano TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);
    await pool.request().query(`
        INSERT INTO podrska_podesavanja (kljuc, vrednost)
        VALUES ('mesecni_troskovi', '5500'), ('troskovi_odrzavanja', '30000')
        ON CONFLICT (kljuc) DO NOTHING
    `);
    await pool.request().query(`
        CREATE TABLE IF NOT EXISTS uplate_mesecne (
            godina INTEGER NOT NULL,
            mesec INTEGER NOT NULL CHECK (mesec >= 1 AND mesec <= 12),
            iznos INTEGER NOT NULL DEFAULT 0 CHECK (iznos >= 0),
            azurirano TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (godina, mesec)
        )
    `);
    await pool.request().query(`
        CREATE TABLE IF NOT EXISTS podrska_dobrotvori (
            id SERIAL PRIMARY KEY,
            ime VARCHAR(150) NOT NULL,
            nivo VARCHAR(30) NOT NULL CHECK (nivo IN ('zaduzbinar', 'dobrotvor', 'prijatelj')),
            napomena VARCHAR(255),
            kreirano TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);
    podrskaTablesInitialized = true;
}

// GET /api/podrska/promo-slike - List pre-made promo images/videos from /slike/mreze
app.get('/api/podrska/promo-slike', async (req, res) => {
    try {
        const promoDir = path.join(__dirname, 'slike', 'mreze');
        if (!fs.existsSync(promoDir)) {
            return res.json({ success: true, files: [] });
        }

        const imageExts = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
        const videoExts = new Set(['.mp4', '.webm']);

        const entries = await fs.promises.readdir(promoDir, { withFileTypes: true });
        const files = entries
            .filter(entry => entry.isFile())
            .map(entry => entry.name)
            .filter(name => {
                const ext = path.extname(name).toLowerCase();
                return imageExts.has(ext) || videoExts.has(ext);
            })
            .sort((a, b) => a.localeCompare(b, 'sr'))
            .map(name => {
                const ext = path.extname(name).toLowerCase();
                const base = path.basename(name, path.extname(name));
                const cleanTitle = base
                    .replace(/^\d+[\s_-]+/, '')
                    .replace(/[_-]+/g, ' ')
                    .trim() || base;
                return {
                    filename: name,
                    title: cleanTitle,
                    url: '/slike/mreze/' + encodeURIComponent(name),
                    isVideo: videoExts.has(ext)
                };
            });

        res.json({ success: true, files });
    } catch (err) {
        console.error('Error listing promo images:', err);
        res.status(500).json({ success: false, error: 'Грешка при учитавању припремљених слика.' });
    }
});

// GET /api/urednik/uplate - Fetch monthly technical costs and last 12 months of donations (owner only)
app.get('/api/urednik/uplate', async (req, res) => {
    try {
        const _ownerPerms = await requireOwner(req, res);
        if (!_ownerPerms) return;

        const pool = await poolPromise;
        await ensurePodrskaTables(pool);

        const settingsRes = await pool.request().query(`
            SELECT kljuc, vrednost FROM podrska_podesavanja
            WHERE kljuc IN ('mesecni_troskovi', 'troskovi_odrzavanja')
        `);
        const podesavanjaMapa = {};
        for (const row of settingsRes.recordset) {
            podesavanjaMapa[row.kljuc] = row.vrednost;
        }
        const mesecniTroskovi = podesavanjaMapa.mesecni_troskovi !== undefined
            ? Math.max(0, parseInt(podesavanjaMapa.mesecni_troskovi, 10) || 0)
            : 5500;
        const troskoviOdrzavanja = podesavanjaMapa.troskovi_odrzavanja !== undefined
            ? Math.max(0, parseInt(podesavanjaMapa.troskovi_odrzavanja, 10) || 0)
            : 30000;

        // Build list of last 12 months (current month first)
        const now = new Date();
        const meseci = [];
        for (let i = 0; i < 12; i++) {
            const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
            meseci.push({
                godina: d.getFullYear(),
                mesec: d.getMonth() + 1,
                iznos: 0
            });
        }

        const oldest = meseci[meseci.length - 1];
        const uplateRes = await pool.request()
            .input('minGodina', sql.Int, oldest.godina)
            .query(`
                SELECT godina, mesec, iznos
                FROM uplate_mesecne
                WHERE godina >= @minGodina
            `);

        const mapa = {};
        for (const row of uplateRes.recordset) {
            mapa[`${row.godina}-${row.mesec}`] = parseInt(row.iznos, 10) || 0;
        }

        for (const m of meseci) {
            const key = `${m.godina}-${m.mesec}`;
            if (Object.prototype.hasOwnProperty.call(mapa, key)) {
                m.iznos = mapa[key];
            }
        }

        res.json({
            success: true,
            mesecniTroskovi,
            troskoviOdrzavanja,
            meseci
        });
    } catch (err) {
        console.error('Error fetching podrska uplate:', err);
        res.status(500).json({ error: 'Грешка при учитавању података о уплатама.' });
    }
});

// POST /api/urednik/uplate - Save monthly technical costs and 12 months of donations (admin only)
app.post('/api/urednik/uplate', async (req, res) => {
    try {
        const _ownerPerms = await requireOwner(req, res);
        if (!_ownerPerms) return;

        const { mesecniTroskovi, troskoviOdrzavanja, meseci } = req.body;
        const troskoviInt = parseInt(mesecniTroskovi, 10);
        const odrzavanjeInt = troskoviOdrzavanja !== undefined && troskoviOdrzavanja !== ''
            ? parseInt(troskoviOdrzavanja, 10)
            : 30000;

        if (isNaN(troskoviInt) || troskoviInt < 0) {
            return res.status(400).json({ error: 'Месечни технички трошкови морају бити ненегативан број.' });
        }

        if (isNaN(odrzavanjeInt) || odrzavanjeInt < 0) {
            return res.status(400).json({ error: 'Минимални трошкови одржавања морају бити ненегативан број.' });
        }

        if (!Array.isArray(meseci) || meseci.length === 0) {
            return res.status(400).json({ error: 'Недостају подаци за месеце.' });
        }

        const pool = await poolPromise;
        await ensurePodrskaTables(pool);

        await pool.request()
            .input('vrednost', sql.VarChar, String(troskoviInt))
            .query(`
                INSERT INTO podrska_podesavanja (kljuc, vrednost, azurirano)
                VALUES ('mesecni_troskovi', @vrednost, CURRENT_TIMESTAMP)
                ON CONFLICT (kljuc)
                DO UPDATE SET vrednost = EXCLUDED.vrednost, azurirano = CURRENT_TIMESTAMP
            `);

        await pool.request()
            .input('vrednostOdrz', sql.VarChar, String(odrzavanjeInt))
            .query(`
                INSERT INTO podrska_podesavanja (kljuc, vrednost, azurirano)
                VALUES ('troskovi_odrzavanja', @vrednostOdrz, CURRENT_TIMESTAMP)
                ON CONFLICT (kljuc)
                DO UPDATE SET vrednost = EXCLUDED.vrednost, azurirano = CURRENT_TIMESTAMP
            `);

        for (const item of meseci) {
            const godina = parseInt(item.godina, 10);
            const mesec = parseInt(item.mesec, 10);
            const iznos = parseInt(item.iznos, 10);

            if (isNaN(godina) || isNaN(mesec) || mesec < 1 || mesec > 12 || isNaN(iznos) || iznos < 0) {
                return res.status(400).json({ error: 'Неисправан формат података за месец или износ.' });
            }

            await pool.request()
                .input('godina', sql.Int, godina)
                .input('mesec', sql.Int, mesec)
                .input('iznos', sql.Int, iznos)
                .query(`
                    INSERT INTO uplate_mesecne (godina, mesec, iznos, azurirano)
                    VALUES (@godina, @mesec, @iznos, CURRENT_TIMESTAMP)
                    ON CONFLICT (godina, mesec)
                    DO UPDATE SET iznos = EXCLUDED.iznos, azurirano = CURRENT_TIMESTAMP
                `);
        }

        res.json({
            success: true,
            message: 'Подаци о уплатама и техничким трошковима су успешно сачувани.'
        });
    } catch (err) {
        console.error('Error saving podrska uplate:', err);
        res.status(500).json({ error: 'Грешка при чувању података о уплатама.' });
    }
});

// GET /api/opste/podrska - Public list of opt-in supporters grouped by tier (no monetary amounts)
app.get('/api/opste/podrska', async (req, res) => {
    try {
        const pool = await poolPromise;
        await ensurePodrskaTables(pool);

        const result = await pool.request().query(`
            SELECT id, ime, nivo, napomena, kreirano
            FROM podrska_dobrotvori
            ORDER BY id ASC
        `);

        res.json({
            success: true,
            dobrotvori: result.recordset || []
        });
    } catch (err) {
        console.error('Error fetching podrska dobrotvori:', err);
        res.status(500).json({ error: 'Грешка при учитавању списка подршке.' });
    }
});

// POST /api/urednik/dobrotvori - Add an opt-in supporter to public list (owner only)
app.post('/api/urednik/dobrotvori', async (req, res) => {
    try {
        const _ownerPerms = await requireOwner(req, res);
        if (!_ownerPerms) return;

        const ime = String((req.body && req.body.ime) || '').trim();
        const nivo = String((req.body && req.body.nivo) || '').trim();
        const napomena = String((req.body && req.body.napomena) || '').trim();

        if (!ime || ime.length > 150) {
            return res.status(400).json({ error: 'Унесите име, надимак или назив организације (до 150 знакова).' });
        }

        if (!['zaduzbinar', 'dobrotvor', 'prijatelj'].includes(nivo)) {
            return res.status(400).json({ error: 'Неисправан ниво подршке.' });
        }

        if (napomena.length > 255) {
            return res.status(400).json({ error: 'Напомена може имати највише 255 знакова.' });
        }

        const pool = await poolPromise;
        await ensurePodrskaTables(pool);

        const insertRes = await pool.request()
            .input('ime', sql.VarChar, ime)
            .input('nivo', sql.VarChar, nivo)
            .input('napomena', sql.VarChar, napomena || null)
            .query(`
                INSERT INTO podrska_dobrotvori (ime, nivo, napomena)
                VALUES (@ime, @nivo, @napomena)
                RETURNING id, ime, nivo, napomena, kreirano
            `);

        res.json({
            success: true,
            dobrotvor: insertRes.recordset[0]
        });
    } catch (err) {
        console.error('Error adding podrska dobrotvor:', err);
        res.status(500).json({ error: 'Грешка при додавању на списак подршке.' });
    }
});

// DELETE /api/urednik/dobrotvori/:id - Remove a supporter from public list (owner only)
app.delete('/api/urednik/dobrotvori/:id', async (req, res) => {
    try {
        const _ownerPerms = await requireOwner(req, res);
        if (!_ownerPerms) return;

        const id = parseInt(req.params.id, 10);
        if (isNaN(id) || id <= 0) {
            return res.status(400).json({ error: 'Неисправан ID.' });
        }

        const pool = await poolPromise;
        await ensurePodrskaTables(pool);

        await pool.request()
            .input('id', sql.Int, id)
            .query('DELETE FROM podrska_dobrotvori WHERE id = @id');

        res.json({ success: true });
    } catch (err) {
        console.error('Error deleting podrska dobrotvor:', err);
        res.status(500).json({ error: 'Грешка при уклањању са списка подршке.' });
    }
});

// POST /api/upload-profile-picture
app.post('/api/upload-profile-picture', (req, res) => {
    // Check for upload directory existence - moved to consolidated /uploads path
    const uploadDir = path.join(__dirname, 'uploads', 'slike', 'users');
    if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
    }

    // Use a specific storage config for profile pictures to ensure correct path
    const profileStorage = multer.diskStorage({
        destination: function (req, file, cb) {
            cb(null, uploadDir);
        },
        filename: function (req, file, cb) {
            const ext = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '');
            const base = path.basename(file.originalname, path.extname(file.originalname))
                .replace(/[^a-zA-Z0-9_-]/g, '_')
                .slice(0, 80) || 'avatar';
            cb(null, Date.now() + '-' + base + ext);
        }
    });

    const profileUpload = multer({
        storage: profileStorage,
        limits: { fileSize: 100 * 1024 }, // 100KB limit
        fileFilter: (req, file, cb) => {
            if (file.mimetype.startsWith('image/')) {
                cb(null, true);
            } else {
                cb(new Error('Није дозвољен формат фајла. Само слике су дозвољене.'));
            }
        }
    }).single('profile_picture');

    profileUpload(req, res, async function (err) {
        if (err instanceof multer.MulterError) {
            return res.status(400).json({ error: 'Грешка при отпремању: ' + err.message });
        } else if (err) {
            return res.status(400).json({ error: err.message });
        }

        if (!req.file) {
            return res.status(400).json({ error: 'Нисте изабрали фајл.' });
        }

        // Virus scanning
        try {
            const { isInfected, viruses } = await scanFileWithVirusTotal(req.file.path);
            if (isInfected) {
                fs.unlinkSync(req.file.path);
                console.warn(`⚠ Virus detected in profile picture upload: ${viruses.join(', ')}`);
                return res.status(400).json({
                    error: 'Фајл садржи вирус и није могао бити учитан'
                });
            }
        } catch (scanErr) {
            console.error('Virus scan error (fail-open):', scanErr);
            // Continue if scan fails
        }

        const fileUrl = '/slike/users/' + req.file.filename;
        res.json({ url: fileUrl });
    });
});

// Special historical & regional avatar collection helpers
const AVATAR_TIER1_POINTS = 150;
const AVATAR_TIER2_POINTS = 500;
const AVATAR_TIER3_POINTS = 1000;
const VALID_PODRSKA_NIVOI = new Set(['prijatelj', 'dobrotvor', 'zaduzbinar']);
let korisnikPodrskaColumnEnsured = false;

async function ensureKorisnikPodrskaColumn(pool) {
    if (korisnikPodrskaColumnEnsured) return;
    try {
        await pool.request().query('ALTER TABLE korisnik ADD COLUMN IF NOT EXISTS nivo_podrske VARCHAR(30)');
    } catch (err) {
        console.warn('Could not auto-add korisnik.nivo_podrske column:', err.message);
    }
    korisnikPodrskaColumnEnsured = true;
}

function loadAvatarCollectionCatalog() {
    const catalogPath = path.join(__dirname, 'slike', 'avatari', 'kolekcija', 'catalog.json');
    if (!fs.existsSync(catalogPath)) {
        return { tier1Points: AVATAR_TIER1_POINTS, tier2Points: AVATAR_TIER2_POINTS, avatars: [] };
    }
    try {
        const raw = fs.readFileSync(catalogPath, 'utf8');
        const parsed = JSON.parse(raw);
        const list = Array.isArray(parsed.avatars) ? parsed.avatars : [];
        const existing = list.filter(item => {
            if (!item || !item.url) return false;
            const rel = item.url.replace(/^\/+/, '');
            return fs.existsSync(path.join(__dirname, rel));
        });
        return {
            tier1Points: Number(parsed.tier1Points) || AVATAR_TIER1_POINTS,
            tier2Points: Number(parsed.tier2Points) || AVATAR_TIER2_POINTS,
            avatars: existing
        };
    } catch (err) {
        console.error('Error reading avatar collection catalog:', err);
        return { tier1Points: AVATAR_TIER1_POINTS, tier2Points: AVATAR_TIER2_POINTS, avatars: [] };
    }
}

async function getUserAvatarEligibility(pool, userId) {
    const fallback = {
        points: 0,
        nivo_podrske: null,
        is_owner: false,
        unlockedTier: 0,
        ringType: null,
        goldRing: false,
        tier1Points: AVATAR_TIER1_POINTS,
        tier2Points: AVATAR_TIER2_POINTS,
        tier3Points: AVATAR_TIER3_POINTS
    };
    if (!userId) return fallback;

    await ensureKorisnikPodrskaColumn(pool);
    const res = await pool.request()
        .input('uid', sql.Int, userId)
        .query(`
            WITH cp AS (
                SELECT COALESCE(SUM(LEAST(c.cnt, 5)), 0)::int AS misljenja_poeni
                FROM (
                    SELECT cm.id, COUNT(cu.id) AS cnt
                    FROM comments cm
                    INNER JOIN comment_upvotes cu
                        ON cu.comment_id = cm.id
                       AND cu.user_id <> cm.creator
                    WHERE cm.creator = @uid
                    GROUP BY cm.id
                ) c
            )
            SELECT
                k.urednik,
                k.nivo_podrske,
                (
                    COALESCE(k.brojac_stavki, 0) * 10
                    + COALESCE(k.brojac_dogadjaja, 0) * 5
                    + COALESCE(k.brojac_zapisa, 0) * 5
                    + COALESCE((SELECT misljenja_poeni FROM cp), 0)
                ) AS points
            FROM korisnik k
            WHERE k.id = @uid
        `);

    if (!res.recordset || res.recordset.length === 0) return fallback;
    const row = res.recordset[0];
    const points = parseInt(row.points, 10) || 0;
    const isOwner = isOwnerValue(row.urednik);
    const nivo = (row.nivo_podrske && VALID_PODRSKA_NIVOI.has(String(row.nivo_podrske).trim()))
        ? String(row.nivo_podrske).trim()
        : null;

    let unlockedTier = 0;
    let ringType = null;
    if (isOwner || points >= AVATAR_TIER3_POINTS || nivo === 'zaduzbinar') {
        unlockedTier = 3;
        ringType = 'gold';
    } else if (points >= AVATAR_TIER2_POINTS || nivo === 'dobrotvor') {
        unlockedTier = 2;
        ringType = 'silver';
    } else if (points >= AVATAR_TIER1_POINTS || nivo === 'prijatelj') {
        unlockedTier = 1;
    }

    return {
        points,
        nivo_podrske: nivo,
        is_owner: isOwner,
        unlockedTier,
        ringType,
        goldRing: ringType === 'gold',
        tier1Points: AVATAR_TIER1_POINTS,
        tier2Points: AVATAR_TIER2_POINTS,
        tier3Points: AVATAR_TIER3_POINTS
    };
}

// GET /api/avatars - List built-in preset avatars + special historical/regional collection
app.get('/api/avatars', async (req, res) => {
    const avatarsDir = path.join(__dirname, 'slike', 'avatari');
    let basicAvatars = [];
    if (fs.existsSync(avatarsDir)) {
        try {
            const allowedExts = /\.(svg|png|jpe?g|gif|webp)$/i;
            const files = fs.readdirSync(avatarsDir)
                .filter(f => allowedExts.test(f))
                .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
            basicAvatars = files.map(f => '/slike/avatari/' + f);
        } catch (err) {
            console.error('Error reading avatars directory:', err);
            return res.status(500).json({ error: 'Грешка при учитавању аватара' });
        }
    }

    try {
        const catalog = loadAvatarCollectionCatalog();
        let eligibility = {
            points: 0,
            nivo_podrske: null,
            is_owner: false,
            unlockedTier: 0,
            goldRing: false,
            tier1Points: catalog.tier1Points,
            tier2Points: catalog.tier2Points
        };
        if (req.session && req.session.user && req.session.user.id) {
            const pool = await poolPromise;
            eligibility = await getUserAvatarEligibility(pool, req.session.user.id);
        }

        const collection = catalog.avatars.map(item => ({
            id: item.id,
            naziv: item.naziv,
            kategorija: item.kategorija,
            opis: item.opis || '',
            url: item.url,
            unlocked: eligibility.unlockedTier >= 1
        }));

        res.set('Cache-Control', 'no-store');
        res.json({
            avatars: basicAvatars,
            collection,
            userProgress: {
                loggedIn: Boolean(req.session && req.session.user),
                ...eligibility
            }
        });
    } catch (err) {
        console.error('Error building avatar catalog response:', err);
        res.json({ avatars: basicAvatars, collection: [], userProgress: { loggedIn: false, unlockedTier: 0 } });
    }
});

// Serve avatar collection with 7-day cache + seamless .png -> .webp fallback for existing user profiles
app.use('/slike/avatari/kolekcija', (req, res, next) => {
    if (req.path.endsWith('.png')) {
        const webpPath = path.join(__dirname, 'slike', 'avatari', 'kolekcija', req.path.replace(/\.png$/i, '.webp'));
        if (fs.existsSync(webpPath)) {
            res.set('Cache-Control', 'public, max-age=604800');
            return res.sendFile(webpPath);
        }
    }
    next();
}, express.static(path.join(__dirname, 'slike', 'avatari', 'kolekcija'), { maxAge: '7d' }));

// Serve uploaded/custom theme icons from persistent uploads/ikone first (falls back to static ikone/)
app.use('/ikone', express.static(path.join(__dirname, 'uploads', 'ikone'), { maxAge: 0 }));

// Serve static files from the new relocated icon folder for backwards compatibility
app.use('/slike/users', express.static(path.join(__dirname, 'uploads', 'slike', 'users')));
// Require authentication for direct access to uploaded documents (zapisi)
app.use('/uploads/zapisi', (req, res, next) => {
    if (!req.session || !req.session.user) {
        return res.status(401).json({ error: 'Морате бити пријављени' });
    }
    next();
});
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// =========================================================================
// PUBLIC SHARE PREVIEWS (/p/:temaId/:itemId/:sig and /s/:slug)
// =========================================================================

async function ensureJavniPrikaziSchema() {
    try {
        const pool = await poolPromise;
        await pool.query(`
            CREATE TABLE IF NOT EXISTS javni_prikazi (
                id SERIAL PRIMARY KEY,
                slug VARCHAR(80) UNIQUE NOT NULL,
                naslov VARCHAR(200) NOT NULL,
                opis TEXT DEFAULT '',
                tema_id INTEGER NOT NULL,
                pun_opis BOOLEAN DEFAULT FALSE,
                aktivan BOOLEAN DEFAULT TRUE,
                snapshot_json TEXT NOT NULL,
                broj_stavki INTEGER DEFAULT 0,
                kreirao_id INTEGER,
                is_curated BOOLEAN DEFAULT FALSE,
                kreiran TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
                azuriran TIMESTAMP WITH TIME ZONE DEFAULT NOW()
            )
        `);
        await pool.query(`CREATE INDEX IF NOT EXISTS idx_javni_prikazi_slug ON javni_prikazi (slug)`);
        await pool.query(`CREATE INDEX IF NOT EXISTS idx_javni_prikazi_kreirao ON javni_prikazi (kreirao_id, kreiran)`);
        await pool.query(`ALTER TABLE javni_prikazi ADD COLUMN IF NOT EXISTS og_image TEXT`);
        await pool.query(`ALTER TABLE javni_prikazi ADD COLUMN IF NOT EXISTS pregleda INTEGER DEFAULT 0`);
        await pool.query(`ALTER TABLE javni_prikazi ADD COLUMN IF NOT EXISTS poslednji_pregled TIMESTAMP WITH TIME ZONE`);
    } catch (err) {
        console.error('Error ensuring javni_prikazi schema:', err.message);
    }
}

const publicSetViewThrottle = new Map();
const PUBLIC_VIEW_BOT_RE = /facebookexternalhit|whatsapp|viber|telegrambot|twitterbot|linkedinbot|slackbot|discordbot|googlebot|bingbot|yandex|crawler|spider|headless/i;

function trackPublicSetView(slug, req) {
    try {
        const ua = String(req.get('user-agent') || '');
        if (!ua || PUBLIC_VIEW_BOT_RE.test(ua)) return;

        const ip = String(req.ip || req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();
        const key = `${ip}:${slug}`;
        const now = Date.now();
        const lastSeen = publicSetViewThrottle.get(key);
        if (lastSeen && (now - lastSeen) < 5 * 60 * 1000) return;

        publicSetViewThrottle.set(key, now);
        if (publicSetViewThrottle.size > 2000) {
            const cutoff = now - 5 * 60 * 1000;
            for (const [k, ts] of publicSetViewThrottle.entries()) {
                if (ts < cutoff) publicSetViewThrottle.delete(k);
            }
            while (publicSetViewThrottle.size > 2000) {
                const firstKey = publicSetViewThrottle.keys().next().value;
                if (firstKey === undefined) break;
                publicSetViewThrottle.delete(firstKey);
            }
        }

        pool.query(
            `UPDATE javni_prikazi
             SET pregleda = COALESCE(pregleda, 0) + 1,
                 poslednji_pregled = NOW()
             WHERE slug = $1 AND aktivan = TRUE`,
            [slug]
        ).catch(() => {});
    } catch (e) {
        // Non-critical analytics
    }
}

function getShareSecret() {
    return process.env.SHARE_LINK_SECRET || process.env.SESSION_SECRET || 'karta_srb_share_secret_v1';
}

function signPublicPoint(temaId, itemId) {
    return crypto
        .createHmac('sha256', getShareSecret())
        .update(`${String(temaId)}:${String(itemId)}`)
        .digest('hex')
        .slice(0, 10);
}

function verifyPublicPoint(temaId, itemId, sig) {
    if (!sig || typeof sig !== 'string' || !/^[a-f0-9]{10}$/i.test(sig)) return false;
    const expected = signPublicPoint(temaId, itemId);
    try {
        return crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(sig.toLowerCase(), 'utf8'));
    } catch (e) {
        return false;
    }
}

function escapeHtmlAttr(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function trimCacheMap(map, maxEntries) {
    if (map.size <= maxEntries) return;
    const now = Date.now();
    for (const [k, v] of map.entries()) {
        if (!v || v.expiresAt <= now) {
            map.delete(k);
        }
    }
    while (map.size > maxEntries) {
        const firstKey = map.keys().next().value;
        if (firstKey === undefined) break;
        map.delete(firstKey);
    }
}

function renderPregledHtml({ title, description, url, image }) {
    const templatePath = path.join(__dirname, 'pregled.html');
    const html = fs.readFileSync(templatePath, 'utf8');
    const safeTitle = escapeHtmlAttr(title || 'КАРТА.СРБ — Кроз простор и вријеме');
    const safeDesc = escapeHtmlAttr(description || 'Изнад митова и легенди — интерактивна историјска и географска карта.');
    const safeUrl = escapeHtmlAttr(url || 'https://www.xn--80aa2azak.xn--90a3ac/');
    const safeImage = escapeHtmlAttr(image || 'https://www.xn--80aa2azak.xn--90a3ac/slike/og-preview.jpg');

    return html
        .replace(/\{\{OG_TITLE\}\}/g, safeTitle)
        .replace(/\{\{OG_DESCRIPTION\}\}/g, safeDesc)
        .replace(/\{\{OG_URL\}\}/g, safeUrl)
        .replace(/\{\{OG_IMAGE\}\}/g, safeImage);
}

async function fetchThemeOptionsMap(pool, temaId) {
    const optRes = await pool.request()
        .input('tema_id', sql.Int, Number(temaId))
        .query('SELECT tip, redosled, vrednost, boja FROM teme_opcije WHERE tema_id = @tema_id ORDER BY tip, redosled');
    const options = { razred: [], vrsta: [], podvrsta: [] };
    const colors = { razred: [], vrsta: [], podvrsta: [] };
    for (const r of optRes.recordset) {
        if (options[r.tip]) {
            options[r.tip].push(r.vrednost);
            colors[r.tip].push(r.boja || null);
        }
    }
    return { options, colors };
}

async function loadPublicPointData(temaId, itemId) {
    const cacheKey = `${temaId}:${itemId}`;
    const cached = publicPointCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
        return cached.payload;
    }

    const pool = await poolPromise;
    const temaRes = await pool.request()
        .input('tid', sql.Int, Number(temaId))
        .query('SELECT id, naziv, COALESCE(koristi_broj, FALSE) AS koristi_broj FROM teme WHERE id = @tid');

    if (temaRes.recordset.length === 0) return null;
    const temaRow = temaRes.recordset[0];
    const tableName = `Table_${Number(temaId)}`;

    const pointRes = await pool.request()
        .input('uid', sql.Int, Number(itemId))
        .query(`SELECT id, vrsta, podvrsta, razred, vrijeme0, vrijeme1, opis, izvor, tp, tv, tacke0, tacke, dodao_vrijeme, izmjenio_vrijeme, zapis, COALESCE(broj, 1) AS broj, stanje FROM ${tableName} WHERE id = @uid AND stanje = '1'`);

    if (pointRes.recordset.length === 0) return null;
    const row = pointRes.recordset[0];

    const [{ options, colors }, zapisRes, commentsRes] = await Promise.all([
        fetchThemeOptionsMap(pool, temaId),
        row.zapis
            ? pool.request().input('zid', sql.Int, Number(row.zapis)).query('SELECT naziv FROM zapisi WHERE id = @zid')
            : Promise.resolve({ recordset: [] }),
        pool.request()
            .input('target_type', sql.NVarChar, String(temaId))
            .input('target_id', sql.Int, Number(itemId))
            .query(`
                SELECT c.id, c.parent, c.created, c.content, c.fullname, c.profile_picture_url,
                       COALESCE(c.upvote_count, 0) AS upvote_count,
                       COALESCE(c.downvote_count, 0) AS downvote_count,
                       k.slika_url AS author_picture_url, k.korisnik, k.ime, k.prezime,
                       k.nivo_podrske, k.urednik,
                       COALESCE(k.brojac_stavki, 0) AS author_stavki,
                       COALESCE(k.brojac_dogadjaja, 0) AS author_dogadjaja,
                       COALESCE(k.brojac_zapisa, 0) AS author_zapisa
                FROM comments c
                LEFT JOIN korisnik k ON c.creator = k.id
                WHERE c.target_type = @target_type AND c.target_id = @target_id
                ORDER BY c.created ASC
                LIMIT 100
            `)
    ]);

    const razIdx = Number(row.razred);
    const vrsIdx = Number(row.vrsta);
    const podIdx = Number(row.podvrsta);

    let geometry = null;
    try {
        geometry = {
            type: row.tacke0,
            coordinates: JSON.parse(row.tacke)
        };
    } catch (e) {
        geometry = null;
    }

    const publicComments = (commentsRes.recordset || []).map(c => {
        let displayName = c.fullname || 'Корисник';
        if (c.korisnik) displayName = c.korisnik;
        else if (c.ime) displayName = c.ime + (c.prezime ? ' ' + c.prezime : '');

        const basePoints = (parseInt(c.author_stavki, 10) || 0) * 10
            + (parseInt(c.author_dogadjaja, 10) || 0) * 5
            + (parseInt(c.author_zapisa, 10) || 0) * 5;
        let avatarRing = null;
        if (isOwnerValue(c.urednik) || basePoints >= AVATAR_TIER3_POINTS || c.nivo_podrske === 'zaduzbinar') {
            avatarRing = 'gold';
        } else if (basePoints >= AVATAR_TIER2_POINTS || c.nivo_podrske === 'dobrotvor') {
            avatarRing = 'silver';
        }

        return {
            id: c.id,
            parent: c.parent || null,
            created: c.created,
            content: c.content || '',
            fullname: displayName,
            profile_picture_url: c.author_picture_url || c.profile_picture_url || '/slike/user-icon.png',
            avatar_ring: avatarRing,
            upvote_count: parseInt(c.upvote_count, 10) || 0,
            downvote_count: parseInt(c.downvote_count, 10) || 0
        };
    });

    const payload = {
        mode: 'point',
        temaId: Number(temaId),
        temaNaziv: temaRow.naziv || '',
        koristiBroj: Boolean(temaRow.koristi_broj),
        id: Number(row.id),
        razredIdx: Number.isFinite(razIdx) ? razIdx : 0,
        razred: (options.razred[razIdx] !== undefined ? options.razred[razIdx] : String(row.razred || '')),
        vrsta: (options.vrsta[vrsIdx] !== undefined ? options.vrsta[vrsIdx] : String(row.vrsta || '')),
        podvrsta: (options.podvrsta[podIdx] !== undefined ? options.podvrsta[podIdx] : String(row.podvrsta || '')),
        boja: (colors.razred[razIdx] || colors.vrsta[vrsIdx] || null),
        vrijeme0: row.vrijeme0,
        vrijeme1: row.vrijeme1,
        opis: row.opis || '',
        izvor: row.izvor || '',
        prostorno: row.tp,
        vremenski: row.tv,
        broj: parsePositiveBroj(row.broj),
        dodao_vrijeme: row.dodao_vrijeme,
        izmjenio_vrijeme: row.izmjenio_vrijeme,
        zapis: row.zapis || null,
        zapisNaziv: zapisRes.recordset.length > 0 ? zapisRes.recordset[0].naziv : null,
        geometry,
        comments: publicComments
    };

    publicPointCache.set(cacheKey, {
        expiresAt: Date.now() + PUBLIC_PREVIEW_CACHE_TTL_MS,
        payload
    });
    trimCacheMap(publicPointCache, PUBLIC_POINT_CACHE_MAX);

    return payload;
}

async function loadPublicSetData(slug) {
    const cleanSlug = String(slug || '').trim().toLowerCase();
    const cached = publicSetCache.get(cleanSlug);
    if (cached && cached.expiresAt > Date.now()) {
        return cached.payload;
    }

    const pool = await poolPromise;
    const resSet = await pool.request()
        .input('slug', sql.NVarChar, cleanSlug)
        .query(`
            SELECT jp.id, jp.slug, jp.naslov, jp.opis, jp.tema_id, jp.pun_opis, jp.snapshot_json,
                   jp.broj_stavki, jp.is_curated, jp.kreiran,
                   (jp.og_image IS NOT NULL AND jp.og_image <> '') AS has_og_image,
                   t.naziv AS tema_naziv, COALESCE(t.koristi_broj, FALSE) AS koristi_broj
            FROM javni_prikazi jp
            LEFT JOIN teme t ON jp.tema_id = t.id
            WHERE jp.slug = @slug AND jp.aktivan = TRUE
            LIMIT 1
        `);

    if (resSet.recordset.length === 0) return null;
    const row = resSet.recordset[0];

    let snapshot = { features: [], options: { razred: [], vrsta: [], podvrsta: [] }, colors: { razred: [], vrsta: [], podvrsta: [] } };
    try {
        snapshot = JSON.parse(row.snapshot_json);
    } catch (e) {
        return null;
    }

    const payload = {
        mode: 'set',
        slug: row.slug,
        naslov: row.naslov || row.tema_naziv || 'КАРТА.СРБ',
        opis: row.opis || '',
        temaId: Number(row.tema_id),
        temaNaziv: row.tema_naziv || '',
        koristiBroj: Boolean(row.koristi_broj),
        punOpis: Boolean(row.pun_opis),
        isCurated: Boolean(row.is_curated),
        hasOgImage: Boolean(row.has_og_image),
        brojStavki: Number(row.broj_stavki) || (Array.isArray(snapshot.features) ? snapshot.features.length : 0),
        view: snapshot.view || null,
        options: snapshot.options || { razred: [], vrsta: [], podvrsta: [] },
        colors: snapshot.colors || { razred: [], vrsta: [], podvrsta: [] },
        features: Array.isArray(snapshot.features) ? snapshot.features : []
    };

    publicSetCache.set(cleanSlug, {
        expiresAt: Date.now() + PUBLIC_PREVIEW_CACHE_TTL_MS,
        payload
    });
    trimCacheMap(publicSetCache, PUBLIC_SET_CACHE_MAX);

    return payload;
}

// Generate signed single-point share link (any logged-in user)
app.get('/api/share-link', async (req, res) => {
    if (!req.session || !req.session.user) {
        return res.status(401).json({ error: 'Потребна је пријава.' });
    }
    const tema = String(req.query.tema || '').replace(/^Table_/i, '').trim();
    const id = String(req.query.id || '').trim();
    if (!/^\d+$/.test(tema) || !/^\d+$/.test(id)) {
        return res.status(400).json({ error: 'Неисправни параметри.' });
    }

    try {
        const pool = await poolPromise;
        const temaCheck = await pool.request().input('tid', sql.Int, Number(tema)).query('SELECT id FROM teme WHERE id = @tid');
        if (temaCheck.recordset.length === 0) {
            return res.status(404).json({ error: 'Тема није пронађена.' });
        }
        const rowCheck = await pool.request()
            .input('uid', sql.Int, Number(id))
            .query(`SELECT id FROM Table_${Number(tema)} WHERE id = @uid AND stanje = '1'`);
        if (rowCheck.recordset.length === 0) {
            return res.status(404).json({ error: 'Ставка није пронађена или није одобрена.' });
        }

        const sig = signPublicPoint(tema, id);
        const relPath = `/p/${tema}/${id}/${sig}`;
        const reqHost = req.get('host') || '';
        const isLocal = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(reqHost);
        res.json({
            path: relPath,
            punycodeUrl: isLocal ? `http://${reqHost}${relPath}` : `https://www.xn--80aa2azak.xn--90a3ac${relPath}`,
            displayUrl: isLocal ? `http://${reqHost}${relPath}` : `https://карта.срб${relPath}`
        });
    } catch (err) {
        console.error('Error generating share link:', err);
        res.status(500).json({ error: 'Грешка при генерисању линка.' });
    }
});

// Create public share set (any logged-in user: auto-titled, teaser-only, max 5/day; editors: custom title/opis/slug/punOpis)
app.post('/api/share-set', async (req, res) => {
    if (!req.session || !req.session.user) {
        return res.status(401).json({ error: 'Потребна је пријава.' });
    }
    const userId = req.session.user.id;
    const rawTema = String(req.body.temaId || '').replace(/^Table_/i, '').trim();
    if (!/^\d+$/.test(rawTema)) {
        return res.status(400).json({ error: 'Изаберите тему прије дијељења приказа.' });
    }
    const temaId = Number(rawTema);

    const rawIds = Array.isArray(req.body.ids) ? req.body.ids : [];
    const cleanIds = [];
    const seen = new Set();
    for (const val of rawIds) {
        const n = parseInt(val, 10);
        if (Number.isInteger(n) && n > 0 && !seen.has(n)) {
            seen.add(n);
            cleanIds.push(n);
            if (cleanIds.length >= SEARCH_DIRECT_LIMIT) break;
        }
    }
    if (cleanIds.length === 0) {
        return res.status(400).json({ error: 'На карти нема приказаних ставки за дијељење.' });
    }

    try {
        const pool = await poolPromise;
        const perms = await getUserPermissions(userId, pool);
        if (!perms || perms.isBlocked) {
            return res.status(403).json({ error: 'Ваш налог је блокиран.' });
        }
        const isEditor = Boolean(perms.canAccessUrednikTab);

        if (!isEditor) {
            const limitRes = await pool.request()
                .input('uid', sql.Int, userId)
                .query(`SELECT COUNT(*)::int AS cnt FROM javni_prikazi WHERE kreirao_id = @uid AND kreiran > NOW() - INTERVAL '24 hours'`);
            const dailyCount = parseInt(limitRes.recordset[0]?.cnt, 10) || 0;
            if (dailyCount >= 5) {
                return res.status(429).json({ error: 'Можете креирати највише 5 јавних приказа дневно.' });
            }
        }

        const temaRes = await pool.request()
            .input('tid', sql.Int, temaId)
            .query('SELECT id, naziv, COALESCE(koristi_broj, FALSE) AS koristi_broj FROM teme WHERE id = @tid');
        if (temaRes.recordset.length === 0) {
            return res.status(404).json({ error: 'Тема није пронађена.' });
        }
        const temaNaziv = temaRes.recordset[0].naziv || `Тема #${temaId}`;

        // Fetch only approved rows matching the requested IDs (never trust client-supplied text/geometry)
        const idListSql = cleanIds.join(',');
        const [rowsRes, optData] = await Promise.all([
            pool.query(`
                SELECT id, vrsta, podvrsta, razred, vrijeme0, vrijeme1, opis, izvor, tacke0, tacke, COALESCE(broj, 1) AS broj
                FROM Table_${temaId}
                WHERE stanje = '1' AND id IN (${idListSql})
                LIMIT ${SEARCH_DIRECT_LIMIT}
            `),
            fetchThemeOptionsMap(pool, temaId)
        ]);

        const rows = rowsRes.recordset || [];
        if (rows.length === 0) {
            return res.status(404).json({ error: 'Ниједна одобрена ставка није пронађена за овај приказ.' });
        }

        const punOpis = isEditor ? Boolean(req.body.punOpis) : false;

        let naslov;
        let opis = '';
        let slug = '';

        if (isEditor) {
            const customNaslov = String(req.body.naslov || '').trim().slice(0, 180);
            naslov = customNaslov || `${temaNaziv} (${rows.length})`;
            opis = String(req.body.opis || '').trim().slice(0, 600);
            const rawSlug = String(req.body.slug || '').trim().toLowerCase()
                .replace(/[^a-z0-9-]+/g, '-')
                .replace(/^-+|-+$/g, '')
                .slice(0, 60);
            if (rawSlug.length >= 3) {
                slug = rawSlug;
            }
        } else {
            // Safe auto-generated title from theme name + optional sanitized filter summary (no arbitrary user promo text)
            const filterHint = String(req.body.filterHint || '').replace(/https?:\/\/\S+/gi, '').replace(/[<>]/g, '').trim().slice(0, 70);
            naslov = filterHint ? `${temaNaziv} — ${filterHint}` : temaNaziv;
            opis = '';
        }

        if (!slug) {
            slug = crypto.randomBytes(5).toString('hex').slice(0, 8);
        }

        const features = [];
        for (const row of rows) {
            let coords;
            try {
                coords = JSON.parse(row.tacke);
            } catch (e) {
                continue;
            }
            const rawOpis = String(row.opis || '').trim();
            const shortOpis = rawOpis.length > 130 ? (rawOpis.slice(0, 130).trim() + '…') : rawOpis;
            const props = {
                id: Number(row.id),
                r: Number(row.razred) || 0,
                v: Number(row.vrsta) || 0,
                p: Number(row.podvrsta) || 0,
                v0: row.vrijeme0,
                v1: row.vrijeme1,
                b: parsePositiveBroj(row.broj),
                o: punOpis ? rawOpis : shortOpis
            };
            if (punOpis && row.izvor) {
                props.izv = String(row.izvor);
            }
            features.push({
                type: 'Feature',
                geometry: {
                    type: row.tacke0,
                    coordinates: coords
                },
                properties: props
            });
        }

        let cleanView = null;
        if (req.body.view && typeof req.body.view === 'object') {
            const vLat = Number(req.body.view.lat);
            const vLng = Number(req.body.view.lng);
            const vZoom = Number(req.body.view.zoom);
            if (Number.isFinite(vLat) && Number.isFinite(vLng) && Number.isFinite(vZoom) &&
                vLat >= -90 && vLat <= 90 && vLng >= -180 && vLng <= 180 && vZoom >= 1 && vZoom <= 20) {
                cleanView = { lat: vLat, lng: vLng, zoom: Math.round(vZoom) };
            }
        }

        const snapshotJson = JSON.stringify({
            view: cleanView,
            options: optData.options,
            colors: optData.colors,
            features
        });

        // Validate optional 1200x630 JPEG Open Graph preview image captured from the map canvas
        let cleanOgImage = null;
        if (typeof req.body.ogImageBase64 === 'string' && req.body.ogImageBase64.length > 0 && req.body.ogImageBase64.length <= 650000) {
            const mImg = req.body.ogImageBase64.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/);
            if (mImg) {
                cleanOgImage = mImg[1];
            }
        }

        // If editor reused an existing custom slug they own (or any slug as editor), update it; otherwise insert new
        const existingSlug = await pool.request()
            .input('slug', sql.NVarChar, slug)
            .query('SELECT id FROM javni_prikazi WHERE slug = @slug');

        if (existingSlug.recordset.length > 0) {
            if (isEditor && req.body.slug) {
                await pool.request()
                    .input('slug', sql.NVarChar, slug)
                    .input('naslov', sql.NVarChar, naslov)
                    .input('opis', sql.NVarChar, opis)
                    .input('tema_id', sql.Int, temaId)
                    .input('pun_opis', sql.Bit, punOpis)
                    .input('snapshot_json', sql.NVarChar, snapshotJson)
                    .input('broj_stavki', sql.Int, features.length)
                    .input('og_image', sql.NVarChar, cleanOgImage)
                    .query(`
                        UPDATE javni_prikazi
                        SET naslov = @naslov, opis = @opis, tema_id = @tema_id, pun_opis = @pun_opis,
                            snapshot_json = @snapshot_json, broj_stavki = @broj_stavki,
                            og_image = COALESCE(@og_image, og_image),
                            aktivan = TRUE, azuriran = NOW()
                        WHERE slug = @slug
                    `);
                publicSetCache.delete(slug);
                publicOgImageCache.delete('s:' + slug);
            } else {
                slug = slug.slice(0, 50) + '-' + crypto.randomBytes(2).toString('hex');
                await pool.request()
                    .input('slug', sql.NVarChar, slug)
                    .input('naslov', sql.NVarChar, naslov)
                    .input('opis', sql.NVarChar, opis)
                    .input('tema_id', sql.Int, temaId)
                    .input('pun_opis', sql.Bit, punOpis)
                    .input('snapshot_json', sql.NVarChar, snapshotJson)
                    .input('broj_stavki', sql.Int, features.length)
                    .input('kreirao_id', sql.Int, userId)
                    .input('is_curated', sql.Bit, isEditor)
                    .input('og_image', sql.NVarChar, cleanOgImage)
                    .query(`
                        INSERT INTO javni_prikazi (slug, naslov, opis, tema_id, pun_opis, aktivan, snapshot_json, broj_stavki, kreirao_id, is_curated, og_image)
                        VALUES (@slug, @naslov, @opis, @tema_id, @pun_opis, TRUE, @snapshot_json, @broj_stavki, @kreirao_id, @is_curated, @og_image)
                    `);
            }
        } else {
            await pool.request()
                .input('slug', sql.NVarChar, slug)
                .input('naslov', sql.NVarChar, naslov)
                .input('opis', sql.NVarChar, opis)
                .input('tema_id', sql.Int, temaId)
                .input('pun_opis', sql.Bit, punOpis)
                .input('snapshot_json', sql.NVarChar, snapshotJson)
                .input('broj_stavki', sql.Int, features.length)
                .input('kreirao_id', sql.Int, userId)
                .input('is_curated', sql.Bit, isEditor)
                .input('og_image', sql.NVarChar, cleanOgImage)
                .query(`
                    INSERT INTO javni_prikazi (slug, naslov, opis, tema_id, pun_opis, aktivan, snapshot_json, broj_stavki, kreirao_id, is_curated, og_image)
                    VALUES (@slug, @naslov, @opis, @tema_id, @pun_opis, TRUE, @snapshot_json, @broj_stavki, @kreirao_id, @is_curated, @og_image)
                `);
        }

        const relPath = `/s/${slug}`;
        const reqHost = req.get('host') || '';
        const isLocal = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(reqHost);
        res.json({
            slug,
            naslov,
            brojStavki: features.length,
            path: relPath,
            punycodeUrl: isLocal ? `http://${reqHost}${relPath}` : `https://www.xn--80aa2azak.xn--90a3ac${relPath}`,
            displayUrl: isLocal ? `http://${reqHost}${relPath}` : `https://карта.срб${relPath}`
        });
    } catch (err) {
        console.error('Error creating public share set:', err);
        res.status(500).json({ error: 'Грешка при креирању јавног приказа.' });
    }
});

// Editor management of public share sets
app.get('/api/urednik/javni-prikazi', async (req, res) => {
    const perms = await requireUrednikAccess(req, res);
    if (!perms) return;
    try {
        await ensurePosebniNalaziSchema();
        const pool = await poolPromise;
        const [result, nalazUrlsRes] = await Promise.all([
            pool.query(`
                SELECT jp.id, jp.slug, jp.naslov, jp.opis, jp.tema_id, jp.pun_opis, jp.aktivan,
                       jp.broj_stavki, jp.is_curated, jp.kreiran, jp.azuriran,
                       COALESCE(jp.pregleda, 0) AS pregleda, jp.poslednji_pregled,
                       t.naziv AS tema_naziv, k.korisnik AS kreirao_korisnik
                FROM javni_prikazi jp
                LEFT JOIN teme t ON jp.tema_id = t.id
                LEFT JOIN korisnik k ON jp.kreirao_id = k.id
                ORDER BY jp.azuriran DESC
                LIMIT 100
            `),
            pool.query("SELECT url FROM posebni_nalazi WHERE url IS NOT NULL AND url <> ''")
        ]);
        const slugUsageMap = new Map();
        for (const nr of (nalazUrlsRes.recordset || [])) {
            const m = String(nr.url || '').match(/\/s\/([a-z0-9-]+)/i);
            if (m) {
                const s = m[1].toLowerCase();
                slugUsageMap.set(s, (slugUsageMap.get(s) || 0) + 1);
            }
        }
        const prikazi = (result.recordset || []).map(r => ({
            ...r,
            u_nalazima_count: slugUsageMap.get(String(r.slug || '').toLowerCase()) || 0
        }));
        res.json({ prikazi });
    } catch (err) {
        console.error('Error listing javni_prikazi:', err);
        res.status(500).json({ error: 'Грешка при учитавању јавних приказа.' });
    }
});

app.delete('/api/urednik/javni-prikazi/:id', async (req, res) => {
    const perms = await requireUrednikAccess(req, res);
    if (!perms) return;
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Неисправан ID.' });
    }
    try {
        await ensurePosebniNalaziSchema();
        const pool = await poolPromise;
        const lookupRes = await pool.request()
            .input('id', sql.Int, id)
            .query('SELECT slug FROM javni_prikazi WHERE id = @id LIMIT 1');
        if (lookupRes.recordset.length === 0) {
            return res.status(404).json({ error: 'Приказ није пронађен.' });
        }
        const slug = String(lookupRes.recordset[0].slug || '').toLowerCase();
        const refRes = await pool.request()
            .input('pattern', sql.NVarChar, `%/s/${slug}%`)
            .query('SELECT COUNT(*)::int AS cnt FROM posebni_nalazi WHERE LOWER(COALESCE(url, \'\')) LIKE @pattern');
        const refCount = parseInt(refRes.recordset[0]?.cnt, 10) || 0;
        if (refCount > 0) {
            return res.status(409).json({
                error: `Ова јавна веза (/s/${slug}) се користи у Посебним налазима (${refCount}) и заштићена је од брисања. Прво је замијените или обришите у Уредник → посебни налази.`
            });
        }

        const delRes = await pool.request()
            .input('id', sql.Int, id)
            .query('DELETE FROM javni_prikazi WHERE id = @id RETURNING slug');
        if (delRes.recordset.length > 0 && delRes.recordset[0].slug) {
            const delSlug = String(delRes.recordset[0].slug).toLowerCase();
            publicSetCache.delete(delSlug);
            publicOgImageCache.delete('s:' + delSlug);
        }
        res.json({ success: true });
    } catch (err) {
        console.error('Error deleting javni_prikaz:', err);
        res.status(500).json({ error: 'Грешка при брисању приказа.' });
    }
});

// Public API: Mapbox token for public preview map
app.get('/api/public/mapbox', publicPreviewLimiter, (req, res) => {
    res.json({
        tokenDefault: process.env.MAPBOX_TOKEN_DEFAULT || ''
    });
});

// Public API: single point (signed)
app.get('/api/public/point/:temaId/:itemId/:sig', publicPreviewLimiter, async (req, res) => {
    const { temaId, itemId, sig } = req.params;
    if (!/^\d+$/.test(temaId) || !/^\d+$/.test(itemId) || !verifyPublicPoint(temaId, itemId, sig)) {
        return res.status(403).json({ error: 'Неисправан линк.' });
    }
    try {
        const data = await loadPublicPointData(temaId, itemId);
        if (!data) {
            return res.status(404).json({ error: 'Ставка није пронађена.' });
        }
        res.json(data);
    } catch (err) {
        console.error('Error in /api/public/point:', err);
        res.status(500).json({ error: 'Грешка при учитавању ставке.' });
    }
});

// Public API: shared set
app.get('/api/public/set/:slug', publicPreviewLimiter, async (req, res) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    if (!/^[a-z0-9-]{3,80}$/.test(slug)) {
        return res.status(404).json({ error: 'Приказ није пронађен.' });
    }
    try {
        const data = await loadPublicSetData(slug);
        if (!data) {
            return res.status(404).json({ error: 'Приказ није пронађен или је угашен.' });
        }
        trackPublicSetView(slug, req);
        res.json(data);
    } catch (err) {
        console.error('Error in /api/public/set:', err);
        res.status(500).json({ error: 'Грешка при учитавању приказа.' });
    }
});

function extractGeometryCenter(geometry) {
    if (!geometry || !geometry.coordinates) return null;
    const coords = geometry.coordinates;
    if (geometry.type === 'Point' && typeof coords[0] === 'number' && typeof coords[1] === 'number') {
        return [coords[0], coords[1]];
    }
    const bbox = computeBboxFromCoords(coords);
    if (bbox && Number.isFinite(bbox.min_lng) && Number.isFinite(bbox.max_lng) && Number.isFinite(bbox.min_lat) && Number.isFinite(bbox.max_lat)) {
        return [(bbox.min_lng + bbox.max_lng) / 2, (bbox.min_lat + bbox.max_lat) / 2];
    }
    return null;
}

// Public API: Open Graph preview image for a shared set (/s/:slug)
app.get('/api/public/og-image/s/:slug.jpg', publicPreviewLimiter, async (req, res) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const fallbackPath = path.join(__dirname, 'slike', 'og-preview.jpg');
    if (!/^[a-z0-9-]{3,80}$/.test(slug)) {
        return res.sendFile(fallbackPath);
    }

    const cacheKey = 's:' + slug;
    const cached = publicOgImageCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
        res.setHeader('Content-Type', cached.contentType || 'image/jpeg');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        return res.send(cached.buffer);
    }

    try {
        const pool = await poolPromise;
        const r = await pool.request()
            .input('slug', sql.NVarChar, slug)
            .query('SELECT og_image FROM javni_prikazi WHERE slug = @slug AND aktivan = TRUE LIMIT 1');
        const b64 = r.recordset.length > 0 ? r.recordset[0].og_image : null;
        if (!b64) {
            return res.sendFile(fallbackPath);
        }
        const buf = Buffer.from(b64, 'base64');
        publicOgImageCache.set(cacheKey, {
            expiresAt: Date.now() + PUBLIC_OG_IMAGE_CACHE_TTL_MS,
            contentType: 'image/jpeg',
            buffer: buf
        });
        trimCacheMap(publicOgImageCache, PUBLIC_OG_IMAGE_CACHE_MAX);
        res.setHeader('Content-Type', 'image/jpeg');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        return res.send(buf);
    } catch (err) {
        console.error('Error serving set OG image:', err.message);
        return res.sendFile(fallbackPath);
    }
});

// Public API: Open Graph preview image for a single point (/p/:temaId/:itemId/:sig) via Mapbox Static Images
app.get('/api/public/og-image/p/:temaId/:itemId/:sig.jpg', publicPreviewLimiter, async (req, res) => {
    const { temaId, itemId, sig } = req.params;
    const fallbackPath = path.join(__dirname, 'slike', 'og-preview.jpg');
    if (!/^\d+$/.test(temaId) || !/^\d+$/.test(itemId) || !verifyPublicPoint(temaId, itemId, sig)) {
        return res.sendFile(fallbackPath);
    }

    const token = process.env.MAPBOX_TOKEN_DEFAULT;
    if (!token) {
        return res.sendFile(fallbackPath);
    }

    const cacheKey = `p:${temaId}:${itemId}`;
    const cached = publicOgImageCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
        res.setHeader('Content-Type', cached.contentType || 'image/png');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        return res.send(cached.buffer);
    }

    try {
        const data = await loadPublicPointData(temaId, itemId);
        const center = data ? extractGeometryCenter(data.geometry) : null;
        if (!center) {
            return res.sendFile(fallbackPath);
        }
        const lng = Number(center[0]).toFixed(5);
        const lat = Number(center[1]).toFixed(5);
        const staticUrl = `https://api.mapbox.com/styles/v1/mapbox/streets-v12/static/pin-l+f5a615(${lng},${lat})/${lng},${lat},10,0/1200x630?access_token=${encodeURIComponent(token)}`;
        const resp = await axios.get(staticUrl, { responseType: 'arraybuffer', timeout: 6000 });
        const buf = Buffer.from(resp.data);
        const contentType = resp.headers['content-type'] || 'image/png';
        publicOgImageCache.set(cacheKey, {
            expiresAt: Date.now() + PUBLIC_OG_IMAGE_CACHE_TTL_MS,
            contentType,
            buffer: buf
        });
        trimCacheMap(publicOgImageCache, PUBLIC_OG_IMAGE_CACHE_MAX);
        res.setHeader('Content-Type', contentType);
        res.setHeader('Cache-Control', 'public, max-age=86400');
        return res.send(buf);
    } catch (err) {
        console.error('Error serving point OG image:', err.message);
        return res.sendFile(fallbackPath);
    }
});

function resolveLoginRedirect(rawNext) {
    if (!rawNext || typeof rawNext !== 'string') return '/karta.html';
    const trimmed = rawNext.trim();
    if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/karta.html';

    const pMatch = trimmed.match(/^\/p\/(\d+)\/(\d+)\/[a-f0-9]+/i);
    if (pMatch) {
        return `/karta.html?open=p:${pMatch[1]}:${pMatch[2]}`;
    }

    const sMatch = trimmed.match(/^\/s\/([a-z0-9-]+)(?:\?(.*))?$/i);
    if (sMatch) {
        const q = sMatch[2] ? new URLSearchParams(sMatch[2]) : null;
        const autoplay = q && q.get('autoplay') === '1' ? '&autoplay=1' : '';
        return `/karta.html?open=s:${sMatch[1].toLowerCase()}${autoplay}`;
    }

    if (/^\/karta\.html(\?.*)?$/i.test(trimmed)) {
        return trimmed.slice(0, 300);
    }

    return '/karta.html';
}

// Public HTML route: single point with dynamic OG tags
app.get('/p/:temaId/:itemId/:sig', publicPreviewLimiter, async (req, res) => {
    const { temaId, itemId, sig } = req.params;
    if (!/^\d+$/.test(temaId) || !/^\d+$/.test(itemId) || !verifyPublicPoint(temaId, itemId, sig)) {
        return res.redirect('/?veza=istekla');
    }
    // Already logged-in users go straight into the full interactive map (unless explicitly testing guest preview via ?preview=1)
    if (req.session && req.session.user && req.query.preview !== '1') {
        return res.redirect(`/karta.html?open=p:${temaId}:${itemId}`);
    }
    try {
        const data = await loadPublicPointData(temaId, itemId);
        if (!data) {
            return res.redirect('/?veza=istekla');
        }
        const labelParts = [data.vrsta, data.podvrsta].filter(Boolean).join(' — ');
        const ogTitle = `${labelParts || data.temaNaziv} | КАРТА.СРБ`;
        const plainOpis = String(data.opis || '').replace(/\s+/g, ' ').trim();
        const ogDesc = plainOpis
            ? (plainOpis.length > 165 ? plainOpis.slice(0, 165).trim() + '…' : plainOpis)
            : `${data.temaNaziv} — погледај локацију на интерактивној историјској карти КАРТА.СРБ.`;
        const reqHost = req.get('host') || '';
        const baseUrl = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(reqHost)
            ? `http://${reqHost}`
            : 'https://www.xn--80aa2azak.xn--90a3ac';
        const ogImage = process.env.MAPBOX_TOKEN_DEFAULT
            ? `${baseUrl}/api/public/og-image/p/${temaId}/${itemId}/${sig}.jpg`
            : undefined;
        const html = renderPregledHtml({
            title: ogTitle,
            description: ogDesc,
            url: `${baseUrl}/p/${temaId}/${itemId}/${sig}`,
            image: ogImage
        });
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(html);
    } catch (err) {
        console.error('Error rendering /p/:', err);
        res.redirect('/');
    }
});

// Public HTML route: shared set with dynamic OG tags
app.get('/s/:slug', publicPreviewLimiter, async (req, res) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    if (!/^[a-z0-9-]{3,80}$/.test(slug)) {
        return res.redirect('/?veza=istekla');
    }
    // Already logged-in users go straight into the full interactive map (unless explicitly testing guest preview via ?preview=1)
    if (req.session && req.session.user && req.query.preview !== '1') {
        const autoplay = req.query.autoplay === '1' ? '&autoplay=1' : '';
        return res.redirect(`/karta.html?open=s:${encodeURIComponent(slug)}${autoplay}`);
    }
    try {
        const data = await loadPublicSetData(slug);
        if (!data) {
            return res.redirect('/?veza=istekla');
        }
        const countSuffix = ` (${data.brojStavki})`;
        const cleanTitle = String(data.naslov || data.temaNaziv || 'КАРТА.СРБ').trim();
        const ogTitle = (cleanTitle.endsWith(countSuffix) ? cleanTitle : `${cleanTitle}${countSuffix}`) + ' | КАРТА.СРБ';
        const plainOpis = String(data.opis || '').replace(/\s+/g, ' ').trim();
        const ogDesc = plainOpis
            ? (plainOpis.length > 165 ? plainOpis.slice(0, 165).trim() + '…' : plainOpis)
            : `Интерактивни приказ ${data.brojStavki} локација из теме „${data.temaNaziv}“ на КАРТА.СРБ.`;
        const reqHost = req.get('host') || '';
        const baseUrl = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(reqHost)
            ? `http://${reqHost}`
            : 'https://www.xn--80aa2azak.xn--90a3ac';
        const ogImage = data.hasOgImage
            ? `${baseUrl}/api/public/og-image/s/${encodeURIComponent(slug)}.jpg`
            : undefined;
        const html = renderPregledHtml({
            title: ogTitle,
            description: ogDesc,
            url: `${baseUrl}/s/${slug}`,
            image: ogImage
        });
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(html);
    } catch (err) {
        console.error('Error rendering /s/:', err);
        res.redirect('/');
    }
});

// Serve PWA Service Worker without caching & Manifest with standard MIME type
app.get('/sw.js', (req, res) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.sendFile(path.join(__dirname, 'sw.js'));
});

app.get('/manifest.webmanifest', (req, res) => {
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.sendFile(path.join(__dirname, 'manifest.webmanifest'));
});

// Redirect already-authenticated users straight to the map (essential for PWA launch & "Zapamti me")
app.get(['/', '/index.html'], (req, res, next) => {
    if (req.session && req.session.user && req.query.noredirect !== '1') {
        return res.redirect('/karta.html');
    }
    next();
});

// Serve static files (MUST be after API routes to avoid conflicts)
app.use(express.static(path.join(__dirname, '.')));

async function cleanupExpiredJavniPrikazi() {
    try {
        const pool = await poolPromise;
        const delRes = await pool.query(`
            DELETE FROM javni_prikazi
            WHERE COALESCE(is_curated, FALSE) = FALSE
              AND kreiran < NOW() - INTERVAL '90 days'
            RETURNING slug
        `);
        const deletedRows = delRes.recordset || [];
        if (deletedRows.length > 0) {
            for (const row of deletedRows) {
                if (row.slug) {
                    const s = String(row.slug).toLowerCase();
                    publicSetCache.delete(s);
                    publicOgImageCache.delete('s:' + s);
                }
            }
            console.log(`✓ Cleaned up ${deletedRows.length} expired non-curated public share set(s) (>90 days)`);
        }
    } catch (err) {
        console.error('Error cleaning up expired javni_prikazi:', err.message);
    }
}

// =========================================================================
// WEEKLY SPECIAL FINDINGS ("ПОСЕБНИ НАЛАЗИ" — EVERGREEN DRIP + RESEND QUOTA)
// =========================================================================

let posebniNalaziSchemaReady = false;
async function ensurePosebniNalaziSchema() {
    if (posebniNalaziSchemaReady) return;
    try {
        const pool = await poolPromise;
        await pool.query(`ALTER TABLE korisnik ADD COLUMN IF NOT EXISTS obavjestenja_nalazi SMALLINT NOT NULL DEFAULT 1`);
        await pool.query(`ALTER TABLE korisnik ADD COLUMN IF NOT EXISTS poslednji_nalaz_poslat TIMESTAMP WITH TIME ZONE`);
        await pool.query(`
            CREATE TABLE IF NOT EXISTS posebni_nalazi (
                id SERIAL PRIMARY KEY,
                redosled INTEGER NOT NULL DEFAULT 100,
                naslov VARCHAR(200) NOT NULL,
                kratak_tekst VARCHAR(240) NOT NULL,
                tekst_eposte TEXT NOT NULL,
                url VARCHAR(300) DEFAULT '',
                status VARCHAR(16) NOT NULL DEFAULT 'pending',
                aktivan BOOLEAN NOT NULL DEFAULT TRUE,
                predlozio_id INTEGER,
                odobrio_id INTEGER,
                otvoreno INTEGER NOT NULL DEFAULT 0,
                kreiran TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
                odobren_u TIMESTAMP WITH TIME ZONE
            )
        `);
        await pool.query(`ALTER TABLE posebni_nalazi ADD COLUMN IF NOT EXISTS otvoreno INTEGER NOT NULL DEFAULT 0`);
        await pool.query(`
            CREATE TABLE IF NOT EXISTS posebni_nalazi_isporuke (
                user_id INTEGER NOT NULL,
                nalaz_id INTEGER NOT NULL,
                poslato_u TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
                kanal VARCHAR(16) DEFAULT 'email',
                PRIMARY KEY (user_id, nalaz_id)
            )
        `);
        await pool.query(`
            CREATE TABLE IF NOT EXISTS email_dnevni_brojac (
                datum DATE PRIMARY KEY,
                ukupno INTEGER NOT NULL DEFAULT 0,
                nalazi INTEGER NOT NULL DEFAULT 0,
                azurirano TIMESTAMP WITH TIME ZONE DEFAULT NOW()
            )
        `);
        await pool.query(`
            CREATE TABLE IF NOT EXISTS posebni_nalazi_podesavanja (
                id INTEGER PRIMARY KEY,
                auto_slanje_ukljuceno BOOLEAN NOT NULL DEFAULT FALSE,
                azurirano TIMESTAMP WITH TIME ZONE DEFAULT NOW()
            )
        `);
        await pool.query(`
            INSERT INTO posebni_nalazi_podesavanja (id, auto_slanje_ukljuceno)
            VALUES (1, FALSE)
            ON CONFLICT (id) DO NOTHING
        `);
        posebniNalaziSchemaReady = true;
    } catch (err) {
        console.error('Error ensuring posebni_nalazi schema:', err.message);
    }
}

async function getNalaziAutoSendEnabled(pool) {
    const r = await pool.query('SELECT auto_slanje_ukljuceno FROM posebni_nalazi_podesavanja WHERE id = 1 LIMIT 1');
    const row = r.recordset && r.recordset[0];
    return Boolean(row && row.auto_slanje_ukljuceno);
}

async function setNalaziAutoSendEnabled(pool, enabled) {
    await pool.request()
        .input('val', sql.Bit, Boolean(enabled))
        .query(`
            INSERT INTO posebni_nalazi_podesavanja (id, auto_slanje_ukljuceno, azurirano)
            VALUES (1, @val, NOW())
            ON CONFLICT (id) DO UPDATE
            SET auto_slanje_ukljuceno = @val, azurirano = NOW()
        `);
}

function signUnsubscribeNalazi(userId) {
    return crypto
        .createHmac('sha256', getShareSecret())
        .update(`unsub_nalazi:${String(userId)}`)
        .digest('hex')
        .slice(0, 14);
}

function verifyUnsubscribeNalazi(userId, sig) {
    if (!sig || typeof sig !== 'string' || !/^[a-f0-9]{14}$/i.test(sig)) return false;
    const expected = signUnsubscribeNalazi(userId);
    try {
        return crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(sig.toLowerCase(), 'utf8'));
    } catch (e) {
        return false;
    }
}

function normalizeNalazRelativeUrl(rawUrl) {
    let clean = String(rawUrl || '').trim();
    if (!clean) return '';
    // Strip our own Cyrillic or Punycode origin so URLs are stored cleanly as /s/... or /p/...
    clean = clean.replace(/^https?:\/\/(www\.)?(карта\.срб|xn--80aa2azak\.xn--90a3ac)/i, '');
    if (clean && !clean.startsWith('/') && !/^https?:\/\//i.test(clean)) {
        return null; // invalid
    }
    return clean.slice(0, 300);
}

async function validateAndPromoteNalazUrl(pool, rawUrl, shouldPromoteToPermanent) {
    const normalized = normalizeNalazRelativeUrl(rawUrl);
    if (normalized === null) {
        return { ok: false, error: 'Веза мора бити интерна (/s/... или /p/...) или почињати са https://.' };
    }
    if (!normalized) {
        return { ok: true, url: '', promoted: false };
    }
    const setMatch = normalized.match(/^\/s\/([a-z0-9-]+)(?:\?.*)?$/i);
    if (setMatch) {
        const slug = setMatch[1].toLowerCase();
        const check = await pool.request()
            .input('slug', sql.NVarChar, slug)
            .query('SELECT id, COALESCE(is_curated, FALSE) AS is_curated FROM javni_prikazi WHERE slug = @slug AND aktivan = TRUE LIMIT 1');
        if (check.recordset.length === 0) {
            return { ok: false, error: `Јавна веза /s/${slug} не постоји или је обрисана. Направите је прво у Подршка → друштвене мреже.` };
        }
        let promoted = false;
        if (!check.recordset[0].is_curated && shouldPromoteToPermanent) {
            await pool.request()
                .input('slug', sql.NVarChar, slug)
                .query('UPDATE javni_prikazi SET is_curated = TRUE WHERE slug = @slug');
            publicSetCache.delete(slug);
            promoted = true;
        }
        return { ok: true, url: normalized, promoted };
    }
    return { ok: true, url: normalized, promoted: false };
}

function buildNalazPublicUrl(rawUrl, baseUrl = 'https://www.xn--80aa2azak.xn--90a3ac') {
    const clean = String(rawUrl || '').trim();
    if (!clean) return baseUrl + '/karta.html';
    if (clean.startsWith('/')) return baseUrl + clean;
    if (/^https?:\/\//i.test(clean)) return clean;
    return baseUrl + '/' + clean;
}

function buildNalazDisplayShareUrl(rawUrl) {
    const clean = normalizeNalazRelativeUrl(rawUrl);
    if (!clean) return 'https://карта.срб';
    if (clean.startsWith('/')) return 'https://карта.срб' + clean;
    return clean;
}

function buildNalazEmailText(nalaz, userId, baseUrl = 'https://www.xn--80aa2azak.xn--90a3ac') {
    const title = String(nalaz.naslov || 'Посебан налаз на КАРТА.СРБ').trim();
    const body = String(nalaz.tekst_eposte || nalaz.kratak_tekst || '').trim();
    const trackedUrl = nalaz.id
        ? `${baseUrl}/api/public/n/${nalaz.id}`
        : buildNalazPublicUrl(nalaz.url, baseUrl);
    const displayShareUrl = buildNalazDisplayShareUrl(nalaz.url);
    const unsubSig = signUnsubscribeNalazi(userId);
    const unsubUrl = `${baseUrl}/api/public/unsubscribe-nalazi/${userId}/${unsubSig}`;

    return [
        title,
        '',
        body,
        '',
        `Погледај на карти: ${trackedUrl}`,
        '',
        'Ако знаш за слично мјесто или причу која би била занимљива, предложи нам одговором на ову поруку како бисмо је додали на листу за остале кориснике.',
        '',
        `Ову поруку можеш слободно прослиједити и пријатељима који још немају налог (${displayShareUrl}).`,
        '',
        '--',
        'КАРТА.СРБ ради без реклама захваљујући добровољној подршци корисника (дио „Подршка“ након пријаве).',
        `Одјава са ове недељне серије: ${unsubUrl}`
    ].join('\n');
}

function buildNalazEmailHtml(nalaz, userId, baseUrl = 'https://www.xn--80aa2azak.xn--90a3ac') {
    const safeTitle = escapeHtmlAttr(nalaz.naslov || 'Посебан налаз на КАРТА.СРБ');
    const safeBody = escapeHtmlAttr(nalaz.tekst_eposte || nalaz.kratak_tekst || '').replace(/\r?\n/g, '<br>');
    // Main link routes through /api/public/n/:id so clicks are counted (and works for both logged-in users and guests/forwards!)
    const trackedUrl = nalaz.id
        ? `${baseUrl}/api/public/n/${nalaz.id}`
        : buildNalazPublicUrl(nalaz.url, baseUrl);
    const shareUrlEncoded = encodeURIComponent(buildNalazPublicUrl(nalaz.url, baseUrl));
    const shareText = `${nalaz.naslov || 'КАРТА.СРБ'} — ${buildNalazDisplayShareUrl(nalaz.url)}`;
    // Gmail/Outlook strip custom viber:// schemes, so route via a normal https:// bridge page
    const viberShareUrl = nalaz.id
        ? `${baseUrl}/api/public/share-viber/${nalaz.id}`
        : `${baseUrl}/api/public/share-viber?text=${encodeURIComponent(shareText)}`;
    const waShareUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
    const tgShareUrl = `https://t.me/share/url?url=${shareUrlEncoded}&text=${encodeURIComponent(nalaz.naslov || 'КАРТА.СРБ')}`;
    const fbShareUrl = `https://www.facebook.com/sharer/sharer.php?u=${shareUrlEncoded}`;
    const xShareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(nalaz.naslov || 'КАРТА.СРБ')}&url=${shareUrlEncoded}`;
    const unsubSig = signUnsubscribeNalazi(userId);
    const unsubUrl = `${baseUrl}/api/public/unsubscribe-nalazi/${userId}/${unsubSig}`;

    // Clean personal-letter layout (avoids marketing/newsletter HTML patterns that trigger Gmail Promotions tab)
    return `<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif; font-size: 15px; line-height: 1.6; color: #222; max-width: 580px;">
<p style="margin: 0 0 12px 0; font-size: 16px; font-weight: 600; color: #14181f;">${safeTitle}</p>
<p style="margin: 0 0 14px 0;">${safeBody}</p>
<p style="margin: 0 0 14px 0;"><a href="${escapeHtmlAttr(trackedUrl)}" style="color: #b86e00; font-weight: 600;">Погледај на карти &rarr;</a></p>
<p style="margin: 0 0 14px 0;">Ако знаш за слично мјесто или причу која би била занимљива, предложи нам одговором на ову поруку како бисмо је додали на листу за остале кориснике.</p>
<p style="margin: 0 0 16px 0; font-size: 13px; color: #555;">
Подијели пријатељима:
<a href="${escapeHtmlAttr(viberShareUrl)}" style="color: #555; text-decoration: underline;">Viber</a> ·
<a href="${escapeHtmlAttr(waShareUrl)}" style="color: #555; text-decoration: underline;">WhatsApp</a> ·
<a href="${escapeHtmlAttr(tgShareUrl)}" style="color: #555; text-decoration: underline;">Telegram</a> ·
<a href="${escapeHtmlAttr(fbShareUrl)}" style="color: #555; text-decoration: underline;">Facebook</a> ·
<a href="${escapeHtmlAttr(xShareUrl)}" style="color: #555; text-decoration: underline;">X</a><br>
<span style="font-size: 12px; color: #777;">Слободно прослиједите и пријатељима који још немају налог — отвориће им се јавни преглед карте.</span>
</p>
<p style="margin: 16px 0 0 0; padding-top: 10px; border-top: 1px solid #e5e7eb; font-size: 12px; color: #777; line-height: 1.5;">
КАРТА.СРБ ради без реклама захваљујући добровољној подршци корисника (дио „Подршка“ након пријаве).<br>
<a href="${escapeHtmlAttr(unsubUrl)}" style="color: #777;">Одјава са ове недељне серије</a> · подешавања у дијелу <em>Корисник</em>.
</p>
</div>`;
}

// HTTPS bridge page for Viber sharing (email clients like Gmail/Outlook strip raw viber:// links)
function renderViberShareBridge(res, shareText, displayUrl) {
    const viberDeepLink = `viber://forward?text=${encodeURIComponent(shareText)}`;
    const safeText = escapeHtmlAttr(shareText);
    const safeUrl = escapeHtmlAttr(displayUrl || 'https://карта.срб');
    const safeViberHref = escapeHtmlAttr(viberDeepLink);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!DOCTYPE html><html lang="sr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Подијели на Viber — КАРТА.СРБ</title></head>
<body style="font-family:Arial,sans-serif;background:#14181f;color:#f1f1f1;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:20px;">
  <div style="max-width:420px;width:100%;background:#1e2430;border:1px solid #7360f2;border-radius:12px;padding:24px;text-align:center;">
    <h2 style="color:#a99bff;margin:0 0 10px 0;font-size:20px;">Подијели на Viber</h2>
    <p style="font-size:14px;color:#dbe1ea;line-height:1.5;margin:0 0 18px 0;">${safeText}</p>
    <a href="${safeViberHref}" style="display:block;background:#7360f2;color:#fff;padding:11px 18px;border-radius:7px;font-weight:700;text-decoration:none;margin-bottom:10px;">Отвори Viber</a>
    <button type="button" id="copyBtn" style="width:100%;background:transparent;color:#f5a615;border:1px solid #f5a615;padding:9px 14px;border-radius:7px;font-weight:600;cursor:pointer;">Копирај везу</button>
    <div id="msg" style="font-size:12px;color:#7ee29a;margin-top:8px;display:none;">Веза је копирана!</div>
    <a href="${safeUrl}" style="display:inline-block;margin-top:14px;color:#cfd6e0;font-size:12px;text-decoration:underline;">Погледај на карти</a>
  </div>
  <script>
    setTimeout(function(){ window.location.href = ${JSON.stringify(viberDeepLink)}; }, 150);
    document.getElementById('copyBtn').onclick = function(){
      var t = ${JSON.stringify(shareText)};
      if (navigator.clipboard) { navigator.clipboard.writeText(t).then(function(){ document.getElementById('msg').style.display='block'; }); }
    };
  </script>
</body></html>`);
}

app.get('/api/public/share-viber/:id', publicPreviewLimiter, async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) return res.redirect('/');
    try {
        await ensurePosebniNalaziSchema();
        const pool = await poolPromise;
        const r = await pool.request().input('id', sql.Int, id).query('SELECT naslov, url FROM posebni_nalazi WHERE id = @id LIMIT 1');
        if (r.recordset.length === 0) return res.redirect('/?veza=istekla');
        const row = r.recordset[0];
        const displayUrl = buildNalazDisplayShareUrl(row.url);
        const shareText = `${row.naslov || 'КАРТА.СРБ'} — ${displayUrl}`;
        return renderViberShareBridge(res, shareText, displayUrl);
    } catch (err) {
        console.error('Error in share-viber:', err.message);
        return res.redirect('/');
    }
});

app.get('/api/public/share-viber', publicPreviewLimiter, (req, res) => {
    const rawText = String(req.query.text || 'КАРТА.СРБ — https://карта.срб').slice(0, 400);
    return renderViberShareBridge(res, rawText, 'https://карта.срб');
});

// Public click-tracking redirector for special findings (/api/public/n/:id)
app.get('/api/public/n/:id', publicPreviewLimiter, async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) {
        return res.redirect('/');
    }
    try {
        await ensurePosebniNalaziSchema();
        const pool = await poolPromise;
        const r = await pool.request()
            .input('id', sql.Int, id)
            .query('UPDATE posebni_nalazi SET otvoreno = COALESCE(otvoreno, 0) + 1 WHERE id = @id RETURNING url');
        if (r.recordset.length === 0) {
            return res.redirect('/?veza=istekla');
        }
        const target = normalizeNalazRelativeUrl(r.recordset[0].url || '') || '/karta.html';
        return res.redirect(target);
    } catch (err) {
        console.error('Error tracking nalaz click:', err.message);
        return res.redirect('/');
    }
});

// Public 1-click unsubscribe from weekly special findings
app.get('/api/public/unsubscribe-nalazi/:uid/:sig', publicPreviewLimiter, async (req, res) => {
    const uid = parseInt(req.params.uid, 10);
    const sig = String(req.params.sig || '');
    if (!Number.isInteger(uid) || uid <= 0 || !verifyUnsubscribeNalazi(uid, sig)) {
        return res.status(403).send('<!DOCTYPE html><html lang="sr"><meta charset="UTF-8"><body style="font-family:Arial;text-align:center;padding:40px;"><h2>Неисправна веза за одјаву.</h2><a href="/">Повратак на КАРТА.СРБ</a></body></html>');
    }
    try {
        await ensurePosebniNalaziSchema();
        const pool = await poolPromise;
        await pool.request()
            .input('uid', sql.Int, uid)
            .query('UPDATE korisnik SET obavjestenja_nalazi = 0 WHERE id = @uid');
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(`<!DOCTYPE html><html lang="sr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Одјава — КАРТА.СРБ</title></head><body style="font-family:Arial,sans-serif;background:#14181f;color:#f1f1f1;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:20px;"><div style="max-width:420px;background:#1e2430;border:1px solid #f5a615;border-radius:10px;padding:24px;text-align:center;"><h2 style="color:#f5a615;margin-top:0;">Одјава је успјешна</h2><p style="font-size:14px;line-height:1.5;color:#dbe1ea;">Више нећете примати недељна обавјештења о посебним налазима и приказима. Подешавања можете поново промијенити у било ком тренутку у дијелу <strong>Корисник</strong>.</p><a href="/" style="display:inline-block;margin-top:12px;background:#f5a615;color:#14181f;padding:9px 18px;border-radius:6px;font-weight:700;text-decoration:none;">Отвори КАРТА.СРБ</a></div></body></html>`);
    } catch (err) {
        console.error('Error unsubscribing from nalazi:', err);
        res.status(500).send('Грешка при одјави.');
    }
});

// Helper: fetch Resend daily & monthly usage for owner dashboard
async function getResendQuotaStats(pool) {
    await ensurePosebniNalaziSchema();
    const [todayRes, monthRes, max30Res] = await Promise.all([
        pool.query("SELECT COALESCE(ukupno, 0) AS ukupno, COALESCE(nalazi, 0) AS nalazi FROM email_dnevni_brojac WHERE datum = CURRENT_DATE"),
        pool.query("SELECT COALESCE(SUM(ukupno), 0)::int AS ukupno, COALESCE(SUM(nalazi), 0)::int AS nalazi FROM email_dnevni_brojac WHERE DATE_TRUNC('month', datum) = DATE_TRUNC('month', CURRENT_DATE)"),
        pool.query("SELECT COALESCE(MAX(ukupno), 0)::int AS max_dan FROM email_dnevni_brojac WHERE datum >= CURRENT_DATE - INTERVAL '30 days'")
    ]);

    const todayRow = todayRes.recordset[0] || { ukupno: 0, nalazi: 0 };
    const monthRow = monthRes.recordset[0] || { ukupno: 0, nalazi: 0 };
    const max30 = parseInt(max30Res.recordset[0]?.max_dan, 10) || 0;

    return {
        todayTotal: parseInt(todayRow.ukupno, 10) || 0,
        todayNalazi: parseInt(todayRow.nalazi, 10) || 0,
        dailyLimit: RESEND_DAILY_LIMIT,
        dailyNalaziCap: Math.floor(RESEND_DAILY_LIMIT * 0.75),
        monthTotal: parseInt(monthRow.ukupno, 10) || 0,
        monthNalazi: parseInt(monthRow.nalazi, 10) || 0,
        monthlyLimit: RESEND_MONTHLY_LIMIT,
        maxDayLast30: max30,
        headerQuota: lastResendHeaderQuota
    };
}

// GET /api/urednik/resend-quota (owner-only)
app.get('/api/urednik/resend-quota', async (req, res) => {
    const perms = await requireOwner(req, res);
    if (!perms) return;
    try {
        const pool = await poolPromise;
        const quota = await getResendQuotaStats(pool);
        res.set('Cache-Control', 'no-store');
        res.json({ success: true, quota });
    } catch (err) {
        console.error('Error loading resend quota:', err);
        res.status(500).json({ error: 'Грешка при учитавању квоте за Resend.' });
    }
});

// GET /api/urednik/posebni-nalazi (editors see approved + own proposals; owner sees all)
app.get('/api/urednik/posebni-nalazi', async (req, res) => {
    const perms = await requireUrednikAccess(req, res);
    if (!perms) return;
    try {
        await ensurePosebniNalaziSchema();
        const pool = await poolPromise;
        const result = perms.isOwner
            ? await pool.query(`
                SELECT pn.*,
                       k.korisnik AS predlozio_korisnik,
                       (SELECT COUNT(*)::int FROM posebni_nalazi_isporuke pni WHERE pni.nalaz_id = pn.id) AS isporuceno
                FROM posebni_nalazi pn
                LEFT JOIN korisnik k ON pn.predlozio_id = k.id
                ORDER BY CASE WHEN pn.status = 'pending' THEN 0 ELSE 1 END, pn.redosled DESC, pn.id DESC
            `)
            : await pool.request()
                .input('uid', sql.Int, perms.userId)
                .query(`
                    SELECT pn.*,
                           k.korisnik AS predlozio_korisnik,
                           (SELECT COUNT(*)::int FROM posebni_nalazi_isporuke pni WHERE pni.nalaz_id = pn.id) AS isporuceno
                    FROM posebni_nalazi pn
                    LEFT JOIN korisnik k ON pn.predlozio_id = k.id
                    WHERE pn.predlozio_id = @uid OR pn.status = 'approved'
                    ORDER BY CASE WHEN pn.status = 'pending' THEN 0 ELSE 1 END, pn.redosled DESC, pn.id DESC
                `);
        const rowsRaw = result.recordset || [];
        // Annotate each finding with link permanence status for /s/... links
        const slugsToCheck = new Set();
        for (const r of rowsRaw) {
            const m = String(r.url || '').match(/\/s\/([a-z0-9-]+)/i);
            if (m) slugsToCheck.add(m[1].toLowerCase());
        }
        const slugStatusMap = new Map();
        if (slugsToCheck.size > 0) {
            const slugList = Array.from(slugsToCheck);
            const slugReq = pool.request();
            const placeholders = slugList.map((s, idx) => {
                const paramName = `slug_${idx}`;
                slugReq.input(paramName, sql.NVarChar, s);
                return `@${paramName}`;
            }).join(',');
            const jRes = await slugReq.query(`SELECT slug, aktivan, COALESCE(is_curated, FALSE) AS is_curated FROM javni_prikazi WHERE slug IN (${placeholders})`);
            for (const jr of (jRes.recordset || [])) {
                slugStatusMap.set(String(jr.slug).toLowerCase(), {
                    exists: Boolean(jr.aktivan),
                    permanent: Boolean(jr.is_curated)
                });
            }
        }

        const nalazi = rowsRaw.map(r => {
            const m = String(r.url || '').match(/\/s\/([a-z0-9-]+)/i);
            let linkStatus = 'ok';
            if (m) {
                const st = slugStatusMap.get(m[1].toLowerCase());
                if (!st || !st.exists) linkStatus = 'missing';
                else if (st.permanent) linkStatus = 'permanent';
                else linkStatus = 'temporary';
            } else if (/\/p\/\d+\/\d+\/[a-f0-9]+/i.test(String(r.url || ''))) {
                linkStatus = 'permanent';
            }
            return {
                ...r,
                otvoreno: parseInt(r.otvoreno, 10) || 0,
                isporuceno: parseInt(r.isporuceno, 10) || 0,
                link_status: linkStatus
            };
        });

        const maxRes = await pool.query('SELECT COALESCE(MAX(redosled), 0)::int AS max_redosled FROM posebni_nalazi');
        const nextRedosled = (parseInt(maxRes.recordset[0]?.max_redosled, 10) || 0) + 1;

        // Compute content runway (how many weeks remain before users run out of unseen approved active findings)
        let runway = null;
        if (perms.isOwner) {
            const approvedActiveIds = nalazi
                .filter(n => n.status === 'approved' && Boolean(n.aktivan))
                .map(n => Number(n.id));
            const activeCount = approvedActiveIds.length;
            let minRemainingForAnyUser = activeCount;
            let usersAtEnd = 0;

            if (activeCount > 0) {
                const maxDeliveredRes = await pool.query(`
                    SELECT
                        k.id AS user_id,
                        COUNT(pni.nalaz_id)::int AS received_cnt
                    FROM korisnik k
                    LEFT JOIN posebni_nalazi_isporuke pni
                        ON pni.user_id = k.id
                        AND pni.nalaz_id IN (SELECT id FROM posebni_nalazi WHERE status = 'approved' AND aktivan = TRUE)
                    WHERE COALESCE(k.obavjestenja_nalazi, 1) = 1
                      AND COALESCE(k.blokiran, FALSE) = FALSE
                    GROUP BY k.id
                `);
                for (const ur of (maxDeliveredRes.recordset || [])) {
                    const rem = Math.max(0, activeCount - (parseInt(ur.received_cnt, 10) || 0));
                    if (rem < minRemainingForAnyUser) minRemainingForAnyUser = rem;
                    if (rem === 0) usersAtEnd++;
                }
            } else {
                minRemainingForAnyUser = 0;
            }

            const nowMs = Date.now();
            const weekMs = 7 * 24 * 60 * 60 * 1000;
            runway = {
                activeCount,
                weeksForNewUsers: activeCount,
                coveredUntilNew: activeCount > 0 ? new Date(nowMs + activeCount * weekMs).toISOString() : null,
                minWeeksRemaining: minRemainingForAnyUser,
                coveredUntilOldest: minRemainingForAnyUser > 0 ? new Date(nowMs + minRemainingForAnyUser * weekMs).toISOString() : null,
                usersAtEnd
            };
        }

        const quota = perms.isOwner ? await getResendQuotaStats(pool) : null;
        const autoSlanjeUkljuceno = await getNalaziAutoSendEnabled(pool);
        res.set('Cache-Control', 'no-store');
        res.json({
            success: true,
            isOwner: perms.isOwner,
            autoSlanjeUkljuceno,
            nextRedosled,
            nalazi,
            quota,
            runway
        });
    } catch (err) {
        console.error('Error listing posebni_nalazi:', err);
        res.status(500).json({ error: 'Грешка при учитавању посебних налаза.' });
    }
});

// POST /api/urednik/posebni-nalazi/podesavanja (owner only: global master switch for weekly drip)
app.post('/api/urednik/posebni-nalazi/podesavanja', async (req, res) => {
    const perms = await requireUrednikAccess(req, res);
    if (!perms) return;
    if (!perms.isOwner) {
        return res.status(403).json({ error: 'Само власник може мијењати главно подешавање слања.' });
    }
    try {
        await ensurePosebniNalaziSchema();
        const pool = await poolPromise;
        const enabled = Boolean(req.body && req.body.auto_slanje_ukljuceno);
        await setNalaziAutoSendEnabled(pool, enabled);
        res.json({
            success: true,
            autoSlanjeUkljuceno: enabled,
            message: enabled
                ? 'Аутоматско слање је укључено.'
                : 'Аутоматско слање је паузирано за све кориснике.'
        });
    } catch (err) {
        console.error('Error updating posebni_nalazi settings:', err);
        res.status(500).json({ error: 'Грешка при чувању подешавања слања.' });
    }
});

// POST /api/urednik/posebni-nalazi (owner -> approved immediately; editor -> pending approval)
app.post('/api/urednik/posebni-nalazi', async (req, res) => {
    const perms = await requireUrednikAccess(req, res);
    if (!perms) return;

    const naslov = String(req.body.naslov || '').trim().slice(0, 200);
    const kratakTekst = String(req.body.kratak_tekst || '').trim().slice(0, 240);
    const tekstEposte = String(req.body.tekst_eposte || '').trim().slice(0, 4000);
    const rawUrl = String(req.body.url || '').trim();
    const parsedRedosled = parseInt(req.body.redosled, 10);

    if (naslov.length < 3 || kratakTekst.length < 5 || tekstEposte.length < 10) {
        return res.status(400).json({ error: 'Попуните наслов, кратак текст за „пуш“ и текст за е-пошту.' });
    }

    const status = perms.isOwner ? 'approved' : 'pending';
    // Owner-created findings start paused so they can test with "Проба" before activating delivery
    const aktivan = perms.isOwner ? (req.body.aktivan === true) : false;

    try {
        await ensurePosebniNalaziSchema();
        const pool = await poolPromise;
        const urlCheck = await validateAndPromoteNalazUrl(pool, rawUrl, perms.isOwner);
        if (!urlCheck.ok) {
            return res.status(400).json({ error: urlCheck.error });
        }
        let redosled = Number.isFinite(parsedRedosled) && parsedRedosled > 0 ? parsedRedosled : null;
        if (!redosled) {
            const maxRes = await pool.query('SELECT COALESCE(MAX(redosled), 0)::int AS max_redosled FROM posebni_nalazi');
            redosled = (parseInt(maxRes.recordset[0]?.max_redosled, 10) || 0) + 1;
        } else {
            const dupRes = await pool.request()
                .input('redosled', sql.Int, redosled)
                .query('SELECT id, naslov FROM posebni_nalazi WHERE redosled = @redosled LIMIT 1');
            if (dupRes.recordset.length > 0) {
                const maxRes = await pool.query('SELECT COALESCE(MAX(redosled), 0)::int AS max_redosled FROM posebni_nalazi');
                const nextFree = (parseInt(maxRes.recordset[0]?.max_redosled, 10) || 0) + 1;
                return res.status(409).json({
                    error: `Редни број #${redosled} већ постоји („${dupRes.recordset[0].naslov}“). Изаберите други број, нпр. ${nextFree}.`
                });
            }
        }
        const ins = await pool.request()
            .input('redosled', sql.Int, redosled)
            .input('naslov', sql.NVarChar, naslov)
            .input('kratak_tekst', sql.NVarChar, kratakTekst)
            .input('tekst_eposte', sql.NVarChar, tekstEposte)
            .input('url', sql.NVarChar, urlCheck.url)
            .input('status', sql.NVarChar, status)
            .input('aktivan', sql.Bit, aktivan)
            .input('predlozio_id', sql.Int, perms.userId)
            .input('odobrio_id', sql.Int, perms.isOwner ? perms.userId : null)
            .query(`
                INSERT INTO posebni_nalazi (redosled, naslov, kratak_tekst, tekst_eposte, url, status, aktivan, predlozio_id, odobrio_id, odobren_u)
                VALUES (@redosled, @naslov, @kratak_tekst, @tekst_eposte, @url, @status, @aktivan, @predlozio_id, @odobrio_id, ${perms.isOwner ? 'NOW()' : 'NULL'})
                RETURNING id
            `);
        const promoNote = urlCheck.promoted ? ' (јавна веза је аутоматски означена као стална)' : '';
        res.json({
            success: true,
            id: ins.recordset[0]?.id,
            status,
            message: (perms.isOwner
                ? 'Налаз је сачуван као паузиран — пошаљите себи „Проба“, па кликните „Активирај“ када је спреман'
                : 'Предлог је послат и чека одобрење власника') + promoNote + '.'
        });
    } catch (err) {
        console.error('Error creating posebni_nalaz:', err);
        res.status(500).json({ error: 'Грешка при чувању налаза.' });
    }
});

// PUT /api/urednik/posebni-nalazi/:id (owner: any; editor: only own pending)
app.put('/api/urednik/posebni-nalazi/:id', async (req, res) => {
    const perms = await requireUrednikAccess(req, res);
    if (!perms) return;
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Неисправан ID.' });

    const naslov = String(req.body.naslov || '').trim().slice(0, 200);
    const kratakTekst = String(req.body.kratak_tekst || '').trim().slice(0, 240);
    const tekstEposte = String(req.body.tekst_eposte || '').trim().slice(0, 4000);
    const rawUrl = String(req.body.url || '').trim();
    const redosled = Number.isFinite(parseInt(req.body.redosled, 10)) ? parseInt(req.body.redosled, 10) : 1;

    if (naslov.length < 3 || kratakTekst.length < 5 || tekstEposte.length < 10) {
        return res.status(400).json({ error: 'Попуните наслов, кратак текст и текст за е-пошту.' });
    }

    try {
        await ensurePosebniNalaziSchema();
        const pool = await poolPromise;
        const check = await pool.request().input('id', sql.Int, id).query('SELECT predlozio_id, status FROM posebni_nalazi WHERE id = @id');
        if (check.recordset.length === 0) return res.status(404).json({ error: 'Налаз није пронађен.' });
        const row = check.recordset[0];
        if (!perms.isOwner && (Number(row.predlozio_id) !== perms.userId || row.status !== 'pending')) {
            return res.status(403).json({ error: 'Можете мијењати само сопствене предлоге на чекању.' });
        }

        if (!Number.isFinite(redosled) || redosled <= 0) {
            return res.status(400).json({ error: 'Редни број мора бити позитиван цио број (1, 2, 3...).' });
        }
        const dupRes = await pool.request()
            .input('redosled', sql.Int, redosled)
            .input('id', sql.Int, id)
            .query('SELECT id, naslov FROM posebni_nalazi WHERE redosled = @redosled AND id <> @id LIMIT 1');
        if (dupRes.recordset.length > 0) {
            const maxRes = await pool.query('SELECT COALESCE(MAX(redosled), 0)::int AS max_redosled FROM posebni_nalazi');
            const nextFree = (parseInt(maxRes.recordset[0]?.max_redosled, 10) || 0) + 1;
            return res.status(409).json({
                error: `Редни број #${redosled} већ постоји („${dupRes.recordset[0].naslov}“). Изаберите други број, нпр. ${nextFree}.`
            });
        }

        const urlCheck = await validateAndPromoteNalazUrl(pool, rawUrl, perms.isOwner);
        if (!urlCheck.ok) {
            return res.status(400).json({ error: urlCheck.error });
        }

        await pool.request()
            .input('id', sql.Int, id)
            .input('redosled', sql.Int, redosled)
            .input('naslov', sql.NVarChar, naslov)
            .input('kratak_tekst', sql.NVarChar, kratakTekst)
            .input('tekst_eposte', sql.NVarChar, tekstEposte)
            .input('url', sql.NVarChar, urlCheck.url)
            .query('UPDATE posebni_nalazi SET redosled = @redosled, naslov = @naslov, kratak_tekst = @kratak_tekst, tekst_eposte = @tekst_eposte, url = @url WHERE id = @id');
        res.json({
            success: true,
            message: urlCheck.promoted
                ? 'Измјене сачуване (јавна веза је аутоматски означена као стална).'
                : 'Измјене су сачуване.'
        });
    } catch (err) {
        console.error('Error updating posebni_nalaz:', err);
        res.status(500).json({ error: 'Грешка при измјени налаза.' });
    }
});

// POST /api/urednik/posebni-nalazi/:id/status (owner-only: approve / reject / toggle aktivan)
app.post('/api/urednik/posebni-nalazi/:id/status', async (req, res) => {
    const perms = await requireOwner(req, res);
    if (!perms) return;
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Неисправан ID.' });

    try {
        await ensurePosebniNalaziSchema();
        const pool = await poolPromise;
        const { action } = req.body || {};
        if (action === 'approve') {
            // Auto-promote any linked /s/<slug> share set to permanent when owner approves
            const cur = await pool.request().input('id', sql.Int, id).query('SELECT url FROM posebni_nalazi WHERE id = @id');
            if (cur.recordset.length > 0 && cur.recordset[0].url) {
                await validateAndPromoteNalazUrl(pool, cur.recordset[0].url, true);
            }
            await pool.request()
                .input('id', sql.Int, id)
                .input('oid', sql.Int, perms.userId)
                .query("UPDATE posebni_nalazi SET status = 'approved', aktivan = TRUE, odobrio_id = @oid, odobren_u = NOW() WHERE id = @id");
        } else if (action === 'reject') {
            await pool.request()
                .input('id', sql.Int, id)
                .input('oid', sql.Int, perms.userId)
                .query("UPDATE posebni_nalazi SET status = 'rejected', aktivan = FALSE, odobrio_id = @oid WHERE id = @id");
        } else if (action === 'toggle_active') {
            await pool.request()
                .input('id', sql.Int, id)
                .query('UPDATE posebni_nalazi SET aktivan = NOT aktivan WHERE id = @id');
        } else {
            return res.status(400).json({ error: 'Непозната акција.' });
        }
        res.json({ success: true });
    } catch (err) {
        console.error('Error updating nalaz status:', err);
        res.status(500).json({ error: 'Грешка при промјени статуса.' });
    }
});

// POST /api/urednik/posebni-nalazi/:id/test (owner-only: send test Push + Email to owner)
app.post('/api/urednik/posebni-nalazi/:id/test', async (req, res) => {
    const perms = await requireOwner(req, res);
    if (!perms) return;
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Неисправан ID.' });

    try {
        await ensurePosebniNalaziSchema();
        const pool = await poolPromise;
        const r = await pool.request().input('id', sql.Int, id).query('SELECT * FROM posebni_nalazi WHERE id = @id');
        if (r.recordset.length === 0) return res.status(404).json({ error: 'Налаз није пронађен.' });
        const nalaz = r.recordset[0];

        const uRes = await pool.request().input('uid', sql.Int, perms.userId).query('SELECT eposta FROM korisnik WHERE id = @uid');
        const ownerEmail = uRes.recordset[0]?.eposta;
        const reqHost = req.get('host') || '';
        const baseUrl = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(reqHost) ? `http://${reqHost}` : 'https://www.xn--80aa2azak.xn--90a3ac';

        let pushSent = 0;
        let pushAttempted = 0;
        let pushNote = '';
        let emailSent = false;
        if (!isWebPushConfigured) {
            pushNote = ' (VAPID кључеви нису подешени на овом серверу)';
        } else {
            try {
                const pRes = await sendPushToUser(pool, perms.userId, {
                    title: `[ПРОБА] ${nalaz.naslov}`,
                    body: nalaz.kratak_tekst,
                    url: `/api/public/n/${nalaz.id}`,
                    tag: `nalaz-test-${nalaz.id}-${Date.now()}`,
                    renotify: true
                });
                pushAttempted = pRes && pRes.attempted ? pRes.attempted : 0;
                pushSent = pRes && pRes.delivered ? pRes.delivered : 0;
                const devList = (pRes && Array.isArray(pRes.deliveredDevices) && pRes.deliveredDevices.length > 0)
                    ? ` (${pRes.deliveredDevices.join(', ')})`
                    : '';
                if (pushAttempted === 0) {
                    pushNote = ' (овај уређај није пријављен у Корисник → „пуш“)';
                } else if (pushSent === 0) {
                    const failInfo = (pRes && Array.isArray(pRes.failedDevices) && pRes.failedDevices.length > 0)
                        ? ` [${pRes.failedDevices.map(f => `${f.label}${f.statusCode ? ' HTTP ' + f.statusCode : ''}`).join(', ')}]`
                        : '';
                    pushNote = ` (покушано: ${pushAttempted}, није испоручено${failInfo} — провјерите дозволу у прегледачу)`;
                } else {
                    pushNote = devList;
                }
            } catch (e) {
                pushNote = ` (грешка: ${e.message})`;
            }
        }

        if (ownerEmail) {
            await sendEmail({
                to: ownerEmail,
                subject: `[ПРОБА] ${nalaz.naslov}`,
                html: buildNalazEmailHtml(nalaz, perms.userId, baseUrl),
                text: buildNalazEmailText(nalaz, perms.userId, baseUrl),
                category: 'nalaz'
            });
            emailSent = true;
        }

        const quota = await getResendQuotaStats(pool);
        res.json({
            success: true,
            pushSent,
            pushAttempted,
            emailSent,
            quota,
            message: `Пробно послато — е-пошта: ${emailSent ? 'ДА' : 'НЕ'}, „пуш“ уређаја: ${pushSent}${pushNote}.`
        });
    } catch (err) {
        console.error('Error sending test nalaz:', err);
        res.status(500).json({ error: 'Грешка при пробном слању: ' + (err.message || '') });
    }
});

// DELETE /api/urednik/posebni-nalazi/:id (owner: any; editor: only own pending)
app.delete('/api/urednik/posebni-nalazi/:id', async (req, res) => {
    const perms = await requireUrednikAccess(req, res);
    if (!perms) return;
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Неисправан ID.' });

    try {
        await ensurePosebniNalaziSchema();
        const pool = await poolPromise;
        const check = await pool.request().input('id', sql.Int, id).query('SELECT predlozio_id, status FROM posebni_nalazi WHERE id = @id');
        if (check.recordset.length === 0) return res.status(404).json({ error: 'Налаз није пронађен.' });
        const row = check.recordset[0];
        if (!perms.isOwner && (Number(row.predlozio_id) !== perms.userId || row.status !== 'pending')) {
            return res.status(403).json({ error: 'Можете обрисати само сопствене предлоге на чекању.' });
        }
        await pool.request().input('id', sql.Int, id).query('DELETE FROM posebni_nalazi_isporuke WHERE nalaz_id = @id');
        await pool.request().input('id', sql.Int, id).query('DELETE FROM posebni_nalazi WHERE id = @id');
        res.json({ success: true });
    } catch (err) {
        console.error('Error deleting posebni_nalaz:', err);
        res.status(500).json({ error: 'Грешка при брисању налаза.' });
    }
});

// Evergreen weekly drip scheduler (checks every 2 hours, sends only 10:00–20:00 Europe/Belgrade)
let weeklyDripInProgress = false;
async function runWeeklyNalaziDrip() {
    if (weeklyDripInProgress) return;
    weeklyDripInProgress = true;
    try {
        // Respect polite daytime hours in Serbia (10:00 - 20:00 Europe/Belgrade)
        const belgradeHourStr = new Intl.DateTimeFormat('en-GB', {
            timeZone: 'Europe/Belgrade',
            hour: '2-digit',
            hour12: false
        }).format(new Date());
        const belgradeHour = parseInt(belgradeHourStr, 10);
        if (!Number.isFinite(belgradeHour) || belgradeHour < 10 || belgradeHour >= 20) {
            return;
        }

        await ensurePosebniNalaziSchema();
        const pool = await poolPromise;

        // Global master switch check
        const autoSendEnabled = await getNalaziAutoSendEnabled(pool);
        if (!autoSendEnabled) return;

        // Check if there are any approved & active findings
        const activeNalaziRes = await pool.query(`
            SELECT id, redosled, naslov, kratak_tekst, tekst_eposte, url
            FROM posebni_nalazi
            WHERE status = 'approved' AND aktivan = TRUE
            ORDER BY redosled ASC, id ASC
        `);
        const activeNalazi = activeNalaziRes.recordset || [];
        if (activeNalazi.length === 0) return;

        const quota = await getResendQuotaStats(pool);
        let remainingEmailCap = Math.max(0, quota.dailyNalaziCap - quota.todayNalazi);
        // Never exceed overall daily limit either (leave at least 10 reserve for login/reset/comments)
        const remainingOverall = Math.max(0, (quota.dailyLimit - 10) - quota.todayTotal);
        remainingEmailCap = Math.min(remainingEmailCap, remainingOverall);

        // Eligible users: opted in, not blocked, registered >= 3 days ago, last finding >= 7 days ago (or never)
        const usersRes = await pool.query(`
            SELECT id, eposta, COALESCE(kanal_obavjestenja, 'email') AS kanal_obavjestenja
            FROM korisnik
            WHERE COALESCE(obavjestenja_nalazi, 1) = 1
              AND COALESCE(blokiran, FALSE) = FALSE
              AND (pristup0 IS NULL OR pristup0 <= NOW() - INTERVAL '3 days')
              AND (poslednji_nalaz_poslat IS NULL OR poslednji_nalaz_poslat <= NOW() - INTERVAL '7 days')
            ORDER BY poslednji_nalaz_poslat ASC NULLS FIRST, id ASC
            LIMIT 120
        `);
        const candidates = usersRes.recordset || [];
        if (candidates.length === 0) return;

        let sentPushUsers = 0;
        let sentEmailUsers = 0;

        for (const user of candidates) {
            const deliveredRes = await pool.request()
                .input('uid', sql.Int, user.id)
                .query('SELECT nalaz_id FROM posebni_nalazi_isporuke WHERE user_id = @uid');
            const deliveredSet = new Set((deliveredRes.recordset || []).map(r => Number(r.nalaz_id)));
            const nextNalaz = activeNalazi.find(n => !deliveredSet.has(Number(n.id)));
            if (!nextNalaz) continue;

            const channel = normalizeNotificationChannel(user.kanal_obavjestenja);
            let deliveredViaPush = false;
            let deliveredViaEmail = false;

            if (channel === 'push' || channel === 'oba') {
                try {
                    const pRes = await sendPushToUser(pool, user.id, {
                        title: nextNalaz.naslov,
                        body: nextNalaz.kratak_tekst,
                        url: `/api/public/n/${nextNalaz.id}`,
                        tag: `nalaz-${nextNalaz.id}`
                    });
                    if (pRes && pRes.delivered > 0) {
                        deliveredViaPush = true;
                        sentPushUsers++;
                    }
                } catch (e) {}
            }

            const wantsEmail = (channel === 'email' || channel === 'oba' || (channel === 'push' && !deliveredViaPush));
            if (wantsEmail && user.eposta && remainingEmailCap > 0) {
                try {
                    await sendEmail({
                        to: user.eposta,
                        subject: nextNalaz.naslov,
                        html: buildNalazEmailHtml(nextNalaz, user.id),
                        text: buildNalazEmailText(nextNalaz, user.id),
                        category: 'nalaz'
                    });
                    deliveredViaEmail = true;
                    remainingEmailCap--;
                    sentEmailUsers++;
                } catch (e) {
                    console.warn(`Drip email failed for user ${user.id}:`, e.message);
                }
            }

            if (deliveredViaPush || deliveredViaEmail) {
                const usedKanal = (deliveredViaPush && deliveredViaEmail) ? 'oba' : (deliveredViaPush ? 'push' : 'email');
                await pool.request()
                    .input('uid', sql.Int, user.id)
                    .input('nid', sql.Int, nextNalaz.id)
                    .input('kanal', sql.NVarChar, usedKanal)
                    .query(`
                        INSERT INTO posebni_nalazi_isporuke (user_id, nalaz_id, kanal)
                        VALUES (@uid, @nid, @kanal)
                        ON CONFLICT (user_id, nalaz_id) DO NOTHING
                    `);
                await pool.request()
                    .input('uid', sql.Int, user.id)
                    .query('UPDATE korisnik SET poslednji_nalaz_poslat = NOW() WHERE id = @uid');
            }
        }

        if (sentPushUsers > 0 || sentEmailUsers > 0) {
            console.log(`✓ Weekly nalaze drip finished: push=${sentPushUsers}, email=${sentEmailUsers}`);
        }
    } catch (err) {
        console.error('Error in runWeeklyNalaziDrip:', err);
    } finally {
        weeklyDripInProgress = false;
    }
}

// =========================================================================
// OWNER MINI-INBOX ("ПОШТА" — reply anonymously as kontakt@карта.срб)
// =========================================================================

let postaSchemaReady = false;
async function ensurePostaSchema() {
    if (postaSchemaReady) return;
    try {
        const pool = await poolPromise;
        await pool.query(`
            CREATE TABLE IF NOT EXISTS posta_poruke (
                id SERIAL PRIMARY KEY,
                smer VARCHAR(8) NOT NULL DEFAULT 'in',
                izvor VARCHAR(16) NOT NULL DEFAULT 'email',
                resend_email_id VARCHAR(120),
                od_adresa VARCHAR(200) NOT NULL,
                od_ime VARCHAR(200) DEFAULT '',
                ka_adresa VARCHAR(200) DEFAULT '',
                naslov VARCHAR(300) DEFAULT '',
                tekst TEXT DEFAULT '',
                prilozi_json TEXT DEFAULT '[]',
                procitano BOOLEAN NOT NULL DEFAULT FALSE,
                odgovoreno BOOLEAN NOT NULL DEFAULT FALSE,
                parent_id INTEGER,
                kreirano TIMESTAMP WITH TIME ZONE DEFAULT NOW()
            )
        `);
        await pool.query(`CREATE INDEX IF NOT EXISTS idx_posta_poruke_smer_kreirano ON posta_poruke (smer, kreirano DESC)`);
        postaSchemaReady = true;
    } catch (err) {
        console.error('Error ensuring posta_poruke schema:', err.message);
    }
}

// GET /api/urednik/posta (owner-only)
app.get('/api/urednik/posta', async (req, res) => {
    const perms = await requireOwner(req, res);
    if (!perms) return;
    try {
        await ensurePostaSchema();
        const pool = await poolPromise;
        const [inRes, outRes] = await Promise.all([
            pool.query(`
                SELECT id, smer, izvor, resend_email_id, od_adresa, od_ime, ka_adresa, naslov, tekst, prilozi_json, procitano, odgovoreno, kreirano
                FROM posta_poruke
                WHERE smer = 'in'
                ORDER BY kreirano DESC, id DESC
                LIMIT 100
            `),
            pool.query(`
                SELECT id, parent_id, ka_adresa, naslov, tekst, kreirano
                FROM posta_poruke
                WHERE smer = 'out'
                ORDER BY kreirano ASC, id ASC
            `)
        ]);
        const repliesByParent = new Map();
        for (const r of (outRes.recordset || [])) {
            const pid = Number(r.parent_id);
            if (!repliesByParent.has(pid)) repliesByParent.set(pid, []);
            repliesByParent.get(pid).push(r);
        }
        const poruke = (inRes.recordset || []).map(row => {
            let prilozi = [];
            try {
                prilozi = JSON.parse(row.prilozi_json || '[]');
                if (!Array.isArray(prilozi)) prilozi = [];
            } catch (e) { prilozi = []; }
            return {
                id: row.id,
                izvor: row.izvor,
                hasResendId: Boolean(row.resend_email_id),
                od_adresa: row.od_adresa,
                od_ime: row.od_ime || '',
                ka_adresa: row.ka_adresa || '',
                naslov: row.naslov || '(без наслова)',
                tekst: row.tekst || '',
                prilozi,
                procitano: Boolean(row.procitano),
                odgovoreno: Boolean(row.odgovoreno),
                kreirano: row.kreirano,
                odgovori: repliesByParent.get(Number(row.id)) || []
            };
        });
        const unreadCount = poruke.filter(p => !p.procitano).length;
        res.set('Cache-Control', 'no-store');
        res.json({ success: true, unreadCount, poruke });
    } catch (err) {
        console.error('Error listing posta_poruke:', err);
        res.status(500).json({ error: 'Грешка при учитавању поште.' });
    }
});

// POST /api/urednik/posta/:id/procitano (owner-only)
app.post('/api/urednik/posta/:id/procitano', async (req, res) => {
    const perms = await requireOwner(req, res);
    if (!perms) return;
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Неисправан ID.' });
    try {
        await ensurePostaSchema();
        const pool = await poolPromise;
        await pool.request().input('id', sql.Int, id).query('UPDATE posta_poruke SET procitano = TRUE WHERE id = @id');
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: 'Грешка.' });
    }
});

// POST /api/urednik/posta/:id/odgovori (owner-only: send reply as КАРТА.СРБ <kontakt@карта.срб>)
app.post('/api/urednik/posta/:id/odgovori', async (req, res) => {
    const perms = await requireOwner(req, res);
    if (!perms) return;
    const id = parseInt(req.params.id, 10);
    const replyText = String(req.body.tekst || '').trim();
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Неисправан ID.' });
    if (replyText.length < 2) return res.status(400).json({ error: 'Унесите текст одговора.' });

    try {
        await ensurePostaSchema();
        const pool = await poolPromise;
        const origRes = await pool.request().input('id', sql.Int, id).query("SELECT id, od_adresa, naslov, tekst FROM posta_poruke WHERE id = @id AND smer = 'in' LIMIT 1");
        if (origRes.recordset.length === 0) return res.status(404).json({ error: 'Порука није пронађена.' });
        const orig = origRes.recordset[0];
        const recipient = String(orig.od_adresa || '').trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient) || recipient === 'anonymous@karta.rs') {
            return res.status(400).json({ error: 'Порука нема исправну адресу е-поште за одговор.' });
        }

        const baseSubject = String(orig.naslov || '').trim();
        const replySubject = /^re:/i.test(baseSubject) ? baseSubject : `Re: ${baseSubject || 'КАРТА.СРБ'}`;
        const safeReplyHtml = escapeHtmlAttr(replyText).replace(/\r?\n/g, '<br>');
        const safeOrigQuote = escapeHtmlAttr(String(orig.tekst || '').slice(0, 600)).replace(/\r?\n/g, '<br>');

        await sendEmail({
            to: recipient,
            subject: replySubject,
            category: 'posta',
            text: `${replyText}\n\n--\nКАРТА.СРБ (kontakt@карта.срб)\n\n> ${String(orig.tekst || '').slice(0, 600).replace(/\r?\n/g, '\n> ')}`,
            html: `<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif; font-size: 15px; line-height: 1.6; color: #222; max-width: 580px;">
<p style="margin: 0 0 14px 0;">${safeReplyHtml}</p>
<p style="margin: 0 0 12px 0; font-size: 13px; color: #666;">Срдачно,<br>КАРТА.СРБ</p>
<div style="margin-top: 14px; padding-left: 10px; border-left: 2px solid #dee2e6; font-size: 12px; color: #777;">${safeOrigQuote}</div>
</div>`
        });

        await pool.request()
            .input('parent_id', sql.Int, id)
            .input('ka_adresa', sql.NVarChar, recipient.slice(0, 200))
            .input('naslov', sql.NVarChar, replySubject.slice(0, 300))
            .input('tekst', sql.NVarChar, replyText.slice(0, 15000))
            .query(`
                INSERT INTO posta_poruke (smer, izvor, od_adresa, od_ime, ka_adresa, naslov, tekst, procitano, parent_id)
                VALUES ('out', 'reply', 'kontakt@карта.срб', 'КАРТА.СРБ', @ka_adresa, @naslov, @tekst, TRUE, @parent_id)
            `);
        await pool.request().input('id', sql.Int, id).query('UPDATE posta_poruke SET procitano = TRUE, odgovoreno = TRUE WHERE id = @id');

        res.json({ success: true, message: `Одговор је послат на ${recipient} као КАРТА.СРБ.` });
    } catch (err) {
        console.error('Error sending reply from posta:', err);
        res.status(500).json({ error: 'Грешка при слању одговора: ' + (err.message || '') });
    }
});

// GET /api/urednik/posta/:id/prilog/:attId (owner-only: stream attachment via fresh Resend download URL)
app.get('/api/urednik/posta/:id/prilog/:attId', async (req, res) => {
    const perms = await requireOwner(req, res);
    if (!perms) return;
    const id = parseInt(req.params.id, 10);
    const attId = String(req.params.attId || '').trim();
    if (!Number.isInteger(id) || id <= 0 || !attId) return res.status(400).send('Неисправан захтјев.');
    if (!process.env.RESEND_API_KEY) return res.status(500).send('RESEND_API_KEY није подешен.');

    try {
        await ensurePostaSchema();
        const pool = await poolPromise;
        const r = await pool.request().input('id', sql.Int, id).query('SELECT resend_email_id FROM posta_poruke WHERE id = @id LIMIT 1');
        const resendEmailId = r.recordset[0]?.resend_email_id;
        if (!resendEmailId) return res.status(404).send('Прилог није доступан.');

        const listResp = await axios.get(`https://api.resend.com/emails/receiving/${encodeURIComponent(resendEmailId)}/attachments`, {
            headers: { 'Authorization': `Bearer ${process.env.RESEND_API_KEY}` },
            timeout: 8000
        });
        const list = (listResp.data && Array.isArray(listResp.data.data)) ? listResp.data.data : [];
        const att = list.find(a => String(a.id) === attId);
        if (!att || !att.download_url) return res.status(404).send('Прилог није пронађен.');

        const safeFilename = String(att.filename || 'prilog').replace(/[\r\n"]/g, '_');
        const ext = path.extname(safeFilename).toLowerCase();
        const BLOCKED_ATTACHMENT_EXTS = new Set([
            '.exe', '.bat', '.cmd', '.com', '.msi', '.scr', '.pif', '.vbs', '.vbe',
            '.js', '.jse', '.wsf', '.wsh', '.ps1', '.hta', '.lnk', '.reg', '.dll',
            '.cpl', '.jar', '.sh', '.docm', '.xlsm', '.pptm', '.dotm', '.xltm'
        ]);
        if (BLOCKED_ATTACHMENT_EXTS.has(ext)) {
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            return res.status(403).send(`<!DOCTYPE html><html lang="sr"><meta charset="UTF-8"><body style="font-family:Arial,sans-serif;background:#14181f;color:#f1f1f1;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:20px;"><div style="max-width:440px;background:#1e2430;border:1px solid #dc3545;border-radius:10px;padding:24px;text-align:center;"><h2 style="color:#ff6b78;margin-top:0;">Преузимање блокирано</h2><p style="font-size:14px;line-height:1.5;">Тип фајла <strong>${escapeHtmlAttr(ext)}</strong> (${escapeHtmlAttr(safeFilename)}) је блокиран из безбједносних разлога (извршни фајл или документ са макроима).</p></div></body></html>`);
        }

        const fileResp = await axios.get(att.download_url, { responseType: 'arraybuffer', timeout: 15000, maxContentLength: 25 * 1024 * 1024 });
        const fileBuffer = Buffer.from(fileResp.data);

        // Scan with VirusTotal if VIRUSTOTAL_API_KEY is configured (reusing existing helper)
        if (VIRUSTOTAL_API_KEY) {
            const tmpPath = path.join(require('os').tmpdir(), `karta_posta_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext.replace(/[^a-z0-9.]/g, '')}`);
            try {
                fs.writeFileSync(tmpPath, fileBuffer);
                const scanRes = await scanFileWithVirusTotal(tmpPath);
                if (scanRes && scanRes.isInfected) {
                    res.setHeader('Content-Type', 'text/html; charset=utf-8');
                    return res.status(403).send(`<!DOCTYPE html><html lang="sr"><meta charset="UTF-8"><body style="font-family:Arial,sans-serif;background:#14181f;color:#f1f1f1;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:20px;"><div style="max-width:440px;background:#1e2430;border:1px solid #dc3545;border-radius:10px;padding:24px;text-align:center;"><h2 style="color:#ff6b78;margin-top:0;">⚠ Откривен могући вирус</h2><p style="font-size:14px;line-height:1.5;">VirusTotal је означио прилог <strong>${escapeHtmlAttr(safeFilename)}</strong> као сумњив или заражен (${escapeHtmlAttr((scanRes.viruses || []).join(', '))}). Преузимање је заустављено ради ваше заштите.</p></div></body></html>`);
                }
            } finally {
                try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch (e) {}
            }
        }

        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Type', att.content_type || 'application/octet-stream');
        res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(safeFilename)}`);
        res.send(fileBuffer);
    } catch (err) {
        console.error('Error downloading inbound attachment:', err.message);
        res.status(500).send('Грешка при преузимању прилога.');
    }
});

// DELETE /api/urednik/posta/:id (owner-only)
app.delete('/api/urednik/posta/:id', async (req, res) => {
    const perms = await requireOwner(req, res);
    if (!perms) return;
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Неисправан ID.' });
    try {
        await ensurePostaSchema();
        const pool = await poolPromise;
        await pool.request().input('id', sql.Int, id).query('DELETE FROM posta_poruke WHERE id = @id OR parent_id = @id');
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: 'Грешка при брисању поруке.' });
    }
});

// ============================================================================
// ŠKOLA (SCHOOL CORNER) API — Curated curriculum, map items, tests & results
// ============================================================================
const skolaSubmitLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Превише послатих тестова у кратком року. Покушајте поново за пар минута.' }
});

const skolaEmailLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 8,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Превише послатих извјештаја е-поштом у последњем сату. Покушајте касније.' }
});

function escapeHtmlSkola(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// GET /api/skola/oblasti — Public read-only list of school topics with coverage stats
app.get('/api/skola/oblasti', async (req, res) => {
    try {
        const razred = req.query.razred ? parseInt(req.query.razred, 10) : null;
        const predmet = req.query.predmet ? String(req.query.predmet).trim() : null;
        const program = req.query.program ? String(req.query.program).trim().toUpperCase() : 'SVI';

        const params = [];
        const where = ['o.aktivan = TRUE'];
        if (Number.isInteger(razred) && razred >= 1 && razred <= 12) {
            params.push(razred);
            where.push(`o.razred = $${params.length}`);
        }
        if (predmet && ['svet_oko_nas', 'istorija', 'geografija'].includes(predmet)) {
            params.push(predmet);
            where.push(`o.predmet = $${params.length}`);
        }
        if (program && program !== 'SVI' && ['RS', 'SRP', 'CG', 'MK'].includes(program)) {
            params.push(program);
            where.push(`('SVI' = ANY(COALESCE(o.programi, ARRAY['SVI']::text[])) OR $${params.length} = ANY(COALESCE(o.programi, ARRAY['SVI']::text[])))`);
        }

        const result = await pool.query(`
            SELECT
                o.id, o.razred, o.predmet, COALESCE(o.programi, ARRAY['SVI']::text[]) AS programi,
                o.slug, o.naziv, o.kratak_opis, o.teze,
                o.centar_lat, o.centar_lng, o.zum, o.redosled, o.planirani_broj,
                COUNT(s.id)::int AS broj_stavki,
                COUNT(s.godina)::int AS broj_sa_godinom
            FROM skola_oblasti o
            LEFT JOIN skola_stavke s ON s.oblast_id = o.id
            WHERE ${where.join(' AND ')}
            GROUP BY o.id
            ORDER BY o.razred ASC, o.predmet ASC, o.redosled ASC, o.id ASC
        `, params);

        const oblasti = result.rows.map(row => {
            const plan = Math.max(1, parseInt(row.planirani_broj, 10) || 6);
            const pokrivenost = Math.min(100, Math.round((row.broj_stavki / plan) * 100));
            return { ...row, pokrivenost };
        });

        res.json({ oblasti });
    } catch (err) {
        console.error('Error fetching skola oblasti:', err.message);
        res.status(500).json({ error: 'Грешка при учитавању школских области.' });
    }
});

// GET /api/skola/top — Top 10 registered solvers (overall or per oblast_id + tip_testa)
app.get('/api/skola/top', async (req, res) => {
    try {
        const oblastId = req.query.oblast_id ? parseInt(req.query.oblast_id, 10) : null;
        const tipTesta = req.query.tip_testa ? String(req.query.tip_testa).trim() : null;

        if (Number.isInteger(oblastId) && oblastId > 0) {
            const validTip = ['slepa_karta', 'pogodi_sa_karte', 'godina_dogadjaj', 'hronologija'].includes(tipTesta)
                ? tipTesta
                : 'slepa_karta';

            const orderClause = validTip === 'slepa_karta'
                ? 'procenat DESC, prosek_odstupanje_m ASC NULLS LAST, vreme_sek ASC'
                : 'procenat DESC, ukupno DESC, vreme_sek ASC';

            const result = await pool.query(`
                WITH ranked AS (
                    SELECT
                        r.korisnik_id,
                        COALESCE(NULLIF(TRIM(k.korisnik), ''), SPLIT_PART(k.eposta, '@', 1)) AS korisnik_ime,
                        r.tacnih,
                        r.ukupno,
                        ROUND((r.tacnih::numeric / GREATEST(r.ukupno, 1)) * 100)::int AS procenat,
                        r.ukupno_odstupanje_m,
                        CASE WHEN r.ukupno_odstupanje_m IS NOT NULL
                             THEN ROUND(r.ukupno_odstupanje_m::numeric / GREATEST(r.ukupno, 1))::int
                             ELSE NULL END AS prosek_odstupanje_m,
                        COALESCE(r.vreme_sek, 0) AS vreme_sek,
                        ROW_NUMBER() OVER (
                            PARTITION BY r.korisnik_id
                            ORDER BY
                                ROUND((r.tacnih::numeric / GREATEST(r.ukupno, 1)) * 100) DESC,
                                ${validTip === 'slepa_karta' ? 'COALESCE(r.ukupno_odstupanje_m, 999999999) ASC,' : 'r.ukupno DESC,'}
                                COALESCE(r.vreme_sek, 999999) ASC
                        ) AS rn
                    FROM skola_rezultati r
                    INNER JOIN korisnik k ON k.id = r.korisnik_id
                    WHERE r.korisnik_id IS NOT NULL
                      AND r.oblast_id = $1
                      AND r.tip_testa = $2
                )
                SELECT korisnik_ime, tacnih, ukupno, procenat, ukupno_odstupanje_m, prosek_odstupanje_m, vreme_sek
                FROM ranked
                WHERE rn = 1
                ORDER BY ${orderClause}
                LIMIT 10
            `, [oblastId, validTip]);

            return res.json({ mode: 'oblast', tip_testa: validTip, top: result.rows });
        }

        // Overall Top 10 registered solvers by number of passed distinct tests (>= 80%) and average accuracy
        const overallRes = await pool.query(`
            WITH best_per_test AS (
                SELECT
                    r.korisnik_id,
                    r.oblast_id,
                    r.tip_testa,
                    MAX(ROUND((r.tacnih::numeric / GREATEST(r.ukupno, 1)) * 100))::int AS best_pct
                FROM skola_rezultati r
                WHERE r.korisnik_id IS NOT NULL AND r.oblast_id IS NOT NULL
                GROUP BY r.korisnik_id, r.oblast_id, r.tip_testa
            )
            SELECT
                COALESCE(NULLIF(TRIM(k.korisnik), ''), SPLIT_PART(k.eposta, '@', 1)) AS korisnik_ime,
                COUNT(*) FILTER (WHERE b.best_pct >= 80)::int AS polozeno_testova,
                COUNT(*)::int AS ukupno_testova,
                ROUND(AVG(b.best_pct))::int AS prosek_procenat
            FROM best_per_test b
            INNER JOIN korisnik k ON k.id = b.korisnik_id
            GROUP BY b.korisnik_id, k.korisnik, k.eposta
            HAVING COUNT(*) FILTER (WHERE b.best_pct >= 80) > 0
            ORDER BY polozeno_testova DESC, prosek_procenat DESC, ukupno_testova DESC
            LIMIT 10
        `);

        res.json({ mode: 'overall', top: overallRes.rows });
    } catch (err) {
        console.error('Error fetching skola top leaderboard:', err.message);
        res.status(500).json({ error: 'Грешка при учитавању листе најбољих решавача.' });
    }
});

// GET /api/skola/napredak — Logged-in user's best percentage per (oblast_id, tip_testa)
app.get('/api/skola/napredak', async (req, res) => {
    if (!req.session || !req.session.user) {
        return res.status(401).json({ error: 'Потребна је пријава.' });
    }
    try {
        const result = await pool.query(`
            SELECT oblast_id, tip_testa,
                   MAX(ROUND((tacnih::numeric / GREATEST(ukupno, 1)) * 100))::int AS najbolji_procenat,
                   COUNT(*)::int AS pokusaja
            FROM skola_rezultati
            WHERE korisnik_id = $1 AND oblast_id IS NOT NULL
            GROUP BY oblast_id, tip_testa
        `, [req.session.user.id]);
        res.json({ napredak: result.rows });
    } catch (err) {
        console.error('Error fetching skola napredak:', err.message);
        res.status(500).json({ error: 'Грешка при учитавању напретка.' });
    }
});

// GET /api/skola/oblasti/:id — Public read-only details and map items for a single school topic
app.get('/api/skola/oblasti/:id', async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Неисправан ID области.' });
    }
    try {
        const oblRes = await pool.query(
            `SELECT id, razred, predmet, slug, naziv, kratak_opis, teze, centar_lat, centar_lng, zum, planirani_broj
             FROM skola_oblasti WHERE id = $1 AND aktivan = TRUE`,
            [id]
        );
        if (oblRes.rows.length === 0) {
            return res.status(404).json({ error: 'Област није пронађена.' });
        }
        const stavkeRes = await pool.query(
            `SELECT id, oblast_id, naziv, alternativni_nazivi, tip_geometrije, geometrija, godina, godina_tekst, opis, kategorija, redosled
             FROM skola_stavke WHERE oblast_id = $1 ORDER BY redosled ASC, id ASC`,
            [id]
        );
        res.json({
            oblast: oblRes.rows[0],
            stavke: stavkeRes.rows
        });
    } catch (err) {
        console.error('Error fetching skola oblast details:', err.message);
        res.status(500).json({ error: 'Грешка при учитавању детаља области.' });
    }
});

// GET /api/skola/moji-rezultati — Logged-in user's saved test history
app.get('/api/skola/moji-rezultati', async (req, res) => {
    if (!req.session || !req.session.user) {
        return res.status(401).json({ error: 'Потребна је пријава за преглед сачуваних резултата.' });
    }
    try {
        const result = await pool.query(`
            SELECT r.id, r.kod, r.tip_testa, r.ime_ucenika, r.odeljenje, r.tacnih, r.ukupno,
                   r.ukupno_odstupanje_m, r.vreme_sek, r.kreirano,
                   o.naziv AS oblast_naziv, o.razred, o.predmet
            FROM skola_rezultati r
            LEFT JOIN skola_oblasti o ON o.id = r.oblast_id
            WHERE r.korisnik_id = $1
            ORDER BY r.kreirano DESC
            LIMIT 25
        `, [req.session.user.id]);
        res.json({ rezultati: result.rows });
    } catch (err) {
        console.error('Error fetching moji skola rezultati:', err.message);
        res.status(500).json({ error: 'Грешка при учитавању резултата.' });
    }
});

// POST /api/skola/rezultati — Save test result (for logged-in users) and/or email report to teacher
app.post('/api/skola/rezultati', skolaSubmitLimiter, (req, res, next) => {
    if (req.body && req.body.nastavnik_eposta && String(req.body.nastavnik_eposta).trim()) {
        return skolaEmailLimiter(req, res, next);
    }
    return next();
}, async (req, res) => {
    try {
        const isLoggedIn = Boolean(req.session && req.session.user);
        const oblastId = parseInt(req.body.oblast_id, 10);
        const tipTesta = String(req.body.tip_testa || '').trim();
        const imeUcenika = String(req.body.ime_ucenika || '').trim().slice(0, 100);
        const odeljenje = String(req.body.odeljenje || '').trim().slice(0, 30);
        const nastavnikEposta = String(req.body.nastavnik_eposta || '').trim().slice(0, 120);
        const tacnih = Math.max(0, parseInt(req.body.tacnih, 10) || 0);
        const ukupno = Math.max(1, Math.min(50, parseInt(req.body.ukupno, 10) || 1));
        const ukupnoOdstupanjeM = req.body.ukupno_odstupanje_m !== undefined && req.body.ukupno_odstupanje_m !== null
            ? Math.max(0, parseInt(req.body.ukupno_odstupanje_m, 10) || 0)
            : null;
        const vremeSek = Math.max(0, Math.min(7200, parseInt(req.body.vreme_sek, 10) || 0));
        const detalji = Array.isArray(req.body.detalji) ? req.body.detalji.slice(0, 30) : [];

        if (!Number.isInteger(oblastId) || oblastId <= 0) {
            return res.status(400).json({ error: 'Неисправна област.' });
        }
        if (!['slepa_karta', 'pogodi_sa_karte', 'godina_dogadjaj', 'hronologija'].includes(tipTesta)) {
            return res.status(400).json({ error: 'Неисправан тип теста.' });
        }

        const oblRes = await pool.query(
            'SELECT id, razred, predmet, naziv FROM skola_oblasti WHERE id = $1',
            [oblastId]
        );
        if (oblRes.rows.length === 0) {
            return res.status(404).json({ error: 'Област није пронађена.' });
        }
        const oblast = oblRes.rows[0];
        const kod = 'SK-' + crypto.randomBytes(3).toString('hex').toUpperCase();

        // Save in DB for logged-in users (or when teacher email is requested as verification record)
        let savedId = null;
        if (isLoggedIn || nastavnikEposta) {
            const ins = await pool.query(`
                INSERT INTO skola_rezultati
                    (kod, korisnik_id, oblast_id, tip_testa, ime_ucenika, odeljenje, tacnih, ukupno, ukupno_odstupanje_m, vreme_sek, detalji)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb)
                RETURNING id
            `, [
                kod,
                isLoggedIn ? req.session.user.id : null,
                oblastId,
                tipTesta,
                imeUcenika || (isLoggedIn ? (req.session.user.username || 'Ученик') : 'Ученик'),
                odeljenje || null,
                Math.min(tacnih, ukupno),
                ukupno,
                ukupnoOdstupanjeM,
                vremeSek,
                JSON.stringify(detalji)
            ]);
            savedId = ins.rows[0].id;
        }

        let emailSent = false;
        // Never spend server Resend email quota for unauthenticated guests
        if (nastavnikEposta && !isLoggedIn) {
            return res.status(403).json({
                error: 'Слање извјештаја са сервера није доступно без пријаве. Користите дугме „Копирај извјештај“ или „Отвори у мојој е-пошти“.'
            });
        }
        if (nastavnikEposta && isLoggedIn) {
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(nastavnikEposta)) {
                return res.status(400).json({ error: 'Неисправна адреса е-поште.' });
            }

            const tipNazivMap = {
                slepa_karta: 'Слијепа карта (прецизност)',
                pogodi_sa_karte: 'Погоди са карте',
                godina_dogadjaj: 'Година ↔ Догађај / Битка',
                hronologija: 'Хронолошка путања на карти'
            };
            const procenat = Math.round((Math.min(tacnih, ukupno) / ukupno) * 100);
            const odstupanjeStr = ukupnoOdstupanjeM !== null
                ? (ukupnoOdstupanjeM >= 1000
                    ? `${(ukupnoOdstupanjeM / 1000).toFixed(1)} km`
                    : `${ukupnoOdstupanjeM} m`)
                : '—';
            const min = Math.floor(vremeSek / 60);
            const sek = String(vremeSek % 60).padStart(2, '0');
            const detaljiRows = detalji.map((d, i) => `
                <tr>
                    <td style="padding:4px 8px;border-bottom:1px solid #eee;">${i + 1}.</td>
                    <td style="padding:4px 8px;border-bottom:1px solid #eee;">${escapeHtmlSkola(d.pitanje || d.naziv || '')}</td>
                    <td style="padding:4px 8px;border-bottom:1px solid #eee;color:${d.tacno ? '#198754' : '#dc3545'};font-weight:600;">${d.tacno ? 'Тачно' : 'Нетачно'}${d.odstupanje_tekst ? ' (' + escapeHtmlSkola(d.odstupanje_tekst) + ')' : ''}</td>
                </tr>
            `).join('');

            const html = `
                <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#222;">
                    <div style="background:#14181f;color:#f5a615;padding:12px 16px;border-radius:6px 6px 0 0;">
                        <strong>КАРТА.СРБ — Школски кутак (Извјештај теста)</strong>
                    </div>
                    <div style="border:1px solid #dee2e6;border-top:none;padding:16px;border-radius:0 0 6px 6px;">
                        <p style="margin:0 0 8px 0;"><strong>Ученик:</strong> ${escapeHtmlSkola(imeUcenika || 'Није унето')}${odeljenje ? ' (' + escapeHtmlSkola(odeljenje) + ')' : ''}</p>
                        <p style="margin:0 0 8px 0;"><strong>Разред и област:</strong> ${oblast.razred}. разред — ${escapeHtmlSkola(oblast.naziv)}</p>
                        <p style="margin:0 0 8px 0;"><strong>Тип теста:</strong> ${tipNazivMap[tipTesta] || tipTesta}</p>
                        <p style="margin:0 0 8px 0;"><strong>Резултат:</strong> <strong>${Math.min(tacnih, ukupno)} / ${ukupno} (${procenat}%)</strong> | Вријеме: ${min}:${sek}${ukupnoOdstupanjeM !== null ? ' | Укупно одступање: ' + odstupanjeStr : ''}</p>
                        <p style="margin:0 0 12px 0;font-size:12px;color:#666;">Верификациони код: <strong>${kod}</strong></p>
                        ${detaljiRows ? `<table style="width:100%;border-collapse:collapse;font-size:13px;"><thead><tr style="background:#f8f9fa;"><th style="text-align:left;padding:5px 8px;">#</th><th style="text-align:left;padding:5px 8px;">Задатак</th><th style="text-align:left;padding:5px 8px;">Исход</th></tr></thead><tbody>${detaljiRows}</tbody></table>` : ''}
                        <p style="margin:14px 0 0 0;font-size:11px;color:#777;">Ова порука је послата из школског кутка на платформи КАРТА.СРБ на захтјев ученика/родитеља.</p>
                    </div>
                </div>
            `;

            await sendEmail({
                to: nastavnikEposta,
                subject: `КАРТА.СРБ Школа: ${imeUcenika || 'Ученик'} (${oblast.razred}. разред) — ${Math.min(tacnih, ukupno)}/${ukupno}`,
                html,
                category: 'skola_rezultat'
            });
            emailSent = true;
        }

        res.json({
            success: true,
            id: savedId,
            kod,
            saved: Boolean(savedId),
            email_sent: emailSent
        });
    } catch (err) {
        console.error('Error saving/sending skola result:', err.message);
        res.status(500).json({ error: 'Грешка при чувању или слању резултата теста.' });
    }
});

app.listen(port, () => {
    console.log(`Server running on http://localhost:${port}`);
    ensureCommentNotificationSchema();
    ensurePushNotificationSchema();
    ensureJavniPrikaziSchema();
    ensurePosebniNalaziSchema();
    ensurePostaSchema();
    ensureDogadjajiNaslovSchema();
    setTimeout(cleanupExpiredJavniPrikazi, 2 * 60 * 1000);
    setInterval(cleanupExpiredJavniPrikazi, 24 * 60 * 60 * 1000);
    if (process.env.NODE_ENV === 'production' || process.env.ENABLE_LOCAL_DRIP === '1') {
        setTimeout(runWeeklyNalaziDrip, 3 * 60 * 1000);
        setInterval(runWeeklyNalaziDrip, 2 * 60 * 60 * 1000);
    } else {
        console.log('ℹ Weekly nalazi drip scheduler disabled outside production (set ENABLE_LOCAL_DRIP=1 to override).');
    }
});

// --- Monthly Digest Logic ---
async function runMonthlyDigest() {
    try {
        const pool = await poolPromise;
        const now = new Date();
        const currentMonthKey = `${now.getFullYear()}-${now.getMonth() + 1}`;
        const statusPath = path.join(__dirname, 'monthly_digest_status.json');

        // Skip if not the first day of the month or already sent this month
        // For testing purposes during implementation, you might want to bypass the date check
        if (now.getDate() !== 1) return;

        let status = { lastSentMonth: '' };
        if (fs.existsSync(statusPath)) {
            try {
                status = JSON.parse(fs.readFileSync(statusPath, 'utf8'));
            } catch (e) {
                console.error('Error reading monthly_digest_status.json:', e);
            }
        }

        if (status.lastSentMonth === currentMonthKey) return;

        console.log(`Starting monthly digest check for ${currentMonthKey}...`);

        const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const startOfThisMonth = new Date(now.getFullYear(), now.getMonth(), 1);

        // 1. Gather stats from the previous month
        const newsCountResult = await pool.request()
            .input('start', sql.DateTime2, startOfLastMonth)
            .input('end', sql.DateTime2, startOfThisMonth)
            .query("SELECT COUNT(*) as count FROM novosti WHERE vrijeme >= @start AND vrijeme < @end");
        const newsCount = newsCountResult.recordset[0].count;

        const dogadjajiCountResult = await pool.request()
            .input('start', sql.DateTime2, startOfLastMonth)
            .input('end', sql.DateTime2, startOfThisMonth)
            .query("SELECT COUNT(*) as count FROM dogadjaji WHERE unos >= @start AND unos < @end AND stanje = '1'");
        const dogadjajiCount = dogadjajiCountResult.recordset[0].count;

        // Sum of Table_X records (items)
        const themesResult = await pool.request().query("SELECT id FROM teme");
        let itemsCount = 0;
        for (const theme of themesResult.recordset) {
            try {
                const tableResult = await pool.request()
                    .input('start', sql.DateTime2, startOfLastMonth)
                    .input('end', sql.DateTime2, startOfThisMonth)
                    .query(`SELECT COUNT(*) as count FROM Table_${theme.id} WHERE dodao_vrijeme >= @start AND dodao_vrijeme < @end AND stanje = '1'`);
                itemsCount += parseInt(tableResult.recordset[0].count) || 0;
            } catch (e) { }
        }

        // Teme table doesn't have created_at, so we count 0 for now as a placeholder
        const themesCount = 0;

        // 2. Find users who were inactive for the entire last month and have notifications enabled
        const recipientsResult = await pool.request()
            .input('start', sql.DateTime2, startOfLastMonth)
            .query(`
                SELECT eposta FROM korisnik 
                WHERE (obavjestenja = true OR obavjestenja = 'true' OR obavjestenja = 1)
                AND (pristup1 < @start OR (pristup1 IS NULL AND (pristup0 < @start OR pristup0 IS NULL)))
            `);
        const recipients = recipientsResult.recordset.map(r => r.eposta).filter(e => e);

        // 3. Only send if there were updates and there are recipients
        if (recipients.length > 0 && (newsCount > 0 || dogadjajiCount > 0 || itemsCount > 0)) {
            await sendEmail({
                to: 'kontakt@1.xn--80aa2azak.xn--90a3ac', // System address as primary recipient
                bcc: recipients,
                subject: 'У међувремену на странама карта.СРБ',
                html: `У протеклих мјесец дана колико нисте били на странама, унето је новости: '${newsCount}', тема: '${themesCount}', ставки: '${itemsCount}', догађаја: '${dogadjajiCount}'. Надамо се да би нешто од овога било вриједно ваше пажње! До поновног логовања, срдачно вас поздрављамо! 
<br><br>
Ако желите да се одјавите са примања ових порука то можете да учините у дијелу "контакт" измјеном поља за обавјештавање!`
            });
            console.log(`✓ Monthly digest sent to ${recipients.length} recipients for period ending ${startOfThisMonth.toDateString()}`);
        } else {
            console.log('Monthly digest skipped: No updates or no inactive recipients found.');
        }

        // 4. Update status so we don't send again this month
        status.lastSentMonth = currentMonthKey;
        fs.writeFileSync(statusPath, JSON.stringify(status, null, 2));

    } catch (err) {
        console.error('Error in monthly digest task:', err);
    }
}

if (process.env.NODE_ENV === 'production' || process.env.ENABLE_LOCAL_DIGEST === '1') {
    // Check every hour
    setInterval(runMonthlyDigest, 3600000);
    // Also run on startup after 1 minute to allow server to stabilize
    setTimeout(runMonthlyDigest, 60000);
} else {
    console.log('ℹ Monthly digest scheduler disabled outside production (set ENABLE_LOCAL_DIGEST=1 to override).');
}
