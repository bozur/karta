/**
 * Historical Date utility & Flatpickr BC/AD (п.н.е. / н.е.) wrapper.
 *
 * Conventions:
 * - Historical calendar has NO year 0: 1 BC (1. п.н.е.) is immediately followed by 1 AD (1. н.е.).
 * - JavaScript Date uses astronomical year numbering:
 *     jsYear >= 1  -> AD year = jsYear
 *     jsYear <= 0  -> BC year = 1 - jsYear  (0 => 1 BC, -1 => 2 BC, -499 => 500 BC)
 * - PostgreSQL TIMESTAMP WITH TIME ZONE supports 4713 BC to 294276 AD.
 * - Input field format:
 *     AD: "YYYY-MM-DD HH:mm"         (100% identical to existing behavior)
 *     BC: "YYYY-MM-DD HH:mm п.н.е."  (readable Serbian Cyrillic; parser also accepts -YYYY-MM-DD HH:mm, BC, p.n.e.)
 */
(function (global) {
    'use strict';

    const MAX_BC_YEAR = 4713;
    const MAX_AD_YEAR = 9999;

    function pad2(n) {
        return String(n).padStart(2, '0');
    }

    function pad4(n) {
        return String(n).padStart(4, '0');
    }

    function historicalToJsYear(histYear, isBC) {
        return isBC ? (1 - histYear) : histYear;
    }

    function jsYearToHistorical(jsYear) {
        if (jsYear <= 0) {
            return { year: 1 - jsYear, isBC: true };
        }
        return { year: jsYear, isBC: false };
    }

    function buildLocalDate(histYear, isBC, month, day, hour, minute, second) {
        if (!Number.isInteger(histYear) || histYear < 1) return null;
        if (isBC && histYear > MAX_BC_YEAR) return null;
        if (!isBC && histYear > MAX_AD_YEAR) return null;
        if (month < 1 || month > 12) return null;
        if (day < 1 || day > 31) return null;
        if (hour < 0 || hour > 23) return null;
        if (minute < 0 || minute > 59) return null;
        if (second < 0 || second > 59) return null;

        const jsYear = historicalToJsYear(histYear, isBC);
        // Use year 2000 initially to avoid JS 0..99 -> 1900..1999 mapping
        const d = new Date(2000, month - 1, day, hour, minute, second, 0);
        d.setFullYear(jsYear);

        if (isNaN(d.getTime())) return null;
        // Strict calendar validation (rejects e.g. Feb 30)
        if (d.getFullYear() !== jsYear || d.getMonth() !== (month - 1) || d.getDate() !== day) {
            return null;
        }
        return d;
    }

    /**
     * Parse user/input string into a JS Date.
     * Accepted formats:
     *   - "YYYY-MM-DD HH:mm" (or 1-4 digit year, optional ":ss", optional "н.е." / "n.e." / "AD")
     *   - "YYYY-MM-DD HH:mm п.н.е." (or "пне" / "p.n.e." / "pne" / "BC" / "BCE")
     *   - "-YYYY-MM-DD HH:mm" (leading minus denotes historical BC year, e.g. -500 => 500 BC)
     *   - When strict === false, time part is optional (defaults to 00:00).
     */
    function parseInput(rawStr, options) {
        if (rawStr instanceof Date) {
            return isNaN(rawStr.getTime()) ? null : new Date(rawStr.getTime());
        }
        if (rawStr === null || rawStr === undefined) return null;

        const strict = !options || options.strict !== false;
        const str = String(rawStr).trim();
        if (!str) return null;

        // Match: optional '-', 1-4 digit year, '-', 2 digit month, '-', 2 digit day,
        // optional/required time (' ' or 'T', HH:mm[:ss]), optional era suffix
        const pattern = strict
            ? /^(-)?(\d{1,4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?(?:\s*(п\.?\s*н\.?\s*е\.?|пне|p\.?\s*n\.?\s*e\.?|pne|bc|bce|н\.?\s*е\.?|не|n\.?\s*e\.?|ne|ad|ce))?$/i
            : /^(-)?(\d{1,4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?(?:\s*(п\.?\s*н\.?\s*е\.?|пне|p\.?\s*n\.?\s*e\.?|pne|bc|bce|н\.?\s*е\.?|не|n\.?\s*e\.?|ne|ad|ce))?$/i;

        const m = str.match(pattern);
        if (!m) return null;

        const hasMinus = Boolean(m[1]);
        const histYear = parseInt(m[2], 10);
        const month = parseInt(m[3], 10);
        const day = parseInt(m[4], 10);
        const hour = m[5] !== undefined ? parseInt(m[5], 10) : 0;
        const minute = m[6] !== undefined ? parseInt(m[6], 10) : 0;
        const second = m[7] !== undefined ? parseInt(m[7], 10) : 0;
        const eraToken = m[8] ? m[8].toLowerCase().replace(/\s+/g, '') : '';

        const isBcToken = /^(п\.?н\.?е\.?|пне|p\.?n\.?e\.?|pne|bc|bce)$/.test(eraToken);
        const isAdToken = /^(н\.?е\.?|не|n\.?e\.?|ne|ad|ce)$/.test(eraToken);

        // Reject contradictory "-500 н.е."
        if (hasMinus && isAdToken) return null;

        const isBC = hasMinus || isBcToken;
        return buildLocalDate(histYear, isBC, month, day, hour, minute, second);
    }

    /**
     * Parse ISO string, Date object, Serbian display string, or input string.
     */
    function parseAny(val) {
        if (!val && val !== 0) return null;
        if (val instanceof Date) {
            return isNaN(val.getTime()) ? null : new Date(val.getTime());
        }
        if (typeof val === 'number') {
            const d = new Date(val);
            return isNaN(d.getTime()) ? null : d;
        }

        const str = String(val).trim();
        if (!str) return null;

        // 1. ISO 8601 (standard or extended 6-digit year, e.g. "-000499-03-15T12:00:00.000Z" or "0000-01-01T00:00:00.000Z")
        if (/^[+-]?\d{4,6}-\d{2}-\d{2}T/.test(str)) {
            const d = new Date(str);
            if (!isNaN(d.getTime())) return d;
        }

        // 2. Our input format ("YYYY-MM-DD HH:mm [п.н.е.]" or "-YYYY-MM-DD HH:mm")
        const fromInput = parseInput(str, { strict: false });
        if (fromInput) return fromInput;

        // 3. Serbian display format: "15. 03. 500. п.н.е. 12:00[:00]" or "14. 12. 1991. 18:23:00"
        const srMatch = str.match(
            /^(\d{1,2})\.\s*(\d{1,2})\.\s*(-)?(\d{1,4})\.?\s*(п\.?\s*н\.?\s*е\.?|пне|p\.?\s*n\.?\s*e\.?|bc|bce)?(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?(?:\s*(п\.?\s*н\.?\s*е\.?|пне|p\.?\s*n\.?\s*e\.?|bc|bce))?$/i
        );
        if (srMatch) {
            const day = parseInt(srMatch[1], 10);
            const month = parseInt(srMatch[2], 10);
            const hasMinus = Boolean(srMatch[3]);
            const year = parseInt(srMatch[4], 10);
            const isBC = hasMinus || Boolean(srMatch[5]) || Boolean(srMatch[9]);
            const hour = srMatch[6] !== undefined ? parseInt(srMatch[6], 10) : 0;
            const minute = srMatch[7] !== undefined ? parseInt(srMatch[7], 10) : 0;
            const second = srMatch[8] !== undefined ? parseInt(srMatch[8], 10) : 0;
            const d = buildLocalDate(year, isBC, month, day, hour, minute, second);
            if (d) return d;
        }

        // 4. Fallback native Date
        const fallback = new Date(str);
        return isNaN(fallback.getTime()) ? null : fallback;
    }

    /**
     * Format Date for input field:
     *   AD: "YYYY-MM-DD HH:mm"
     *   BC: "YYYY-MM-DD HH:mm п.н.е."
     */
    function formatForInput(dateVal) {
        const d = parseAny(dateVal);
        if (!d) return '';
        const { year, isBC } = jsYearToHistorical(d.getFullYear());
        const base = `${pad4(year)}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
        return isBC ? `${base} п.н.е.` : base;
    }

    /**
     * Format Date for human-readable Serbian display:
     *   AD: "DD.MM.YYYY." or "DD.MM.YYYY. HH:mm"
     *   BC: "DD.MM.YYYY. п.н.е." or "DD.MM.YYYY. п.н.е. HH:mm"
     */
    function formatForDisplay(dateVal, includeTime) {
        const d = parseAny(dateVal);
        if (!d) return '';
        const { year, isBC } = jsYearToHistorical(d.getFullYear());
        const datePart = `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${year}.`;
        const eraPart = isBC ? ' п.н.е.' : '';
        if (includeTime) {
            return `${datePart}${eraPart} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
        }
        return `${datePart}${eraPart}`;
    }

    /**
     * Format Date for compact playback display (matches existing D.M.YYYY. style for AD):
     *   AD: "D.M.YYYY."
     *   BC: "D.M.YYYY. п.н.е."
     */
    function formatForPlayback(dateVal) {
        const d = parseAny(dateVal);
        if (!d) return '-';
        const { year, isBC } = jsYearToHistorical(d.getFullYear());
        const base = `${d.getDate()}.${d.getMonth() + 1}.${year}.`;
        return isBC ? `${base} п.н.е.` : base;
    }

    /**
     * Compare two dates (strings or Date objects).
     * Returns < 0 if a < b, 0 if equal, > 0 if a > b, or null if either is invalid.
     */
    function compare(a, b) {
        const da = parseAny(a);
        const db = parseAny(b);
        if (!da || !db) return null;
        return da.getTime() - db.getTime();
    }

    /**
     * Ensure CSS styles for the era toggle button inside Flatpickr header are injected once.
     */
    function ensureEraStyles() {
        if (document.getElementById('historical-fp-styles')) return;
        const style = document.createElement('style');
        style.id = 'historical-fp-styles';
        style.textContent = `
            .flatpickr-current-month {
                display: flex !important;
                align-items: center;
                justify-content: center;
                gap: 4px;
                padding-top: 4px !important;
            }
            .flatpickr-current-month .numInputWrapper {
                width: 6.2ch !important;
            }
            .fp-era-toggle {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                height: 22px;
                padding: 0 6px;
                font-size: 11px;
                font-weight: 600;
                line-height: 1;
                border-radius: 4px;
                border: 1px solid #ced4da;
                background: #f8f9fa;
                color: #495057;
                cursor: pointer;
                white-space: nowrap;
                user-select: none;
                transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
            }
            .fp-era-toggle:hover {
                background: #e9ecef;
            }
            .fp-era-toggle.is-bc {
                background: #fff3cd;
                border-color: #d39e00;
                color: #856404;
            }
            .fp-era-toggle.is-bc:hover {
                background: #ffe8a1;
            }
        `;
        document.head.appendChild(style);
    }

    /**
     * Initialize Flatpickr with BC/AD era support on an element, selector, or jQuery object.
     *
     * Options:
     *   - strict: boolean (default true) - require HH:mm on manual entry
     *   - validateOnBlur: boolean (default false) - red border on invalid input on blur
     *   - locale: Flatpickr locale (defaults to window.SerbianCyrillic || 'sr')
     *   - any other standard Flatpickr option
     */
    function initHistoricalFlatpickr(target, userOptions) {
        if (typeof global.flatpickr === 'undefined') {
            console.error('Flatpickr not loaded!');
            return null;
        }

        ensureEraStyles();

        const opts = Object.assign({}, userOptions || {});
        const strict = opts.strict !== false;
        const validateOnBlur = Boolean(opts.validateOnBlur);
        const userOnReady = opts.onReady;
        const userOnOpen = opts.onOpen;
        const userOnChange = opts.onChange;
        const userOnYearChange = opts.onYearChange;
        const userOnMonthChange = opts.onMonthChange;

        delete opts.strict;
        delete opts.validateOnBlur;

        function attachEraControls(instance) {
            if (!instance || !instance.calendarContainer || instance._historicalAttached) return;
            instance._historicalAttached = true;

            const currentMonthEl = instance.calendarContainer.querySelector('.flatpickr-current-month');
            const yearInput = instance.currentYearElement;
            if (!currentMonthEl || !yearInput) return;

            const eraBtn = document.createElement('button');
            eraBtn.type = 'button';
            eraBtn.className = 'fp-era-toggle';
            eraBtn.title = 'Промијени еру (н.е. / п.н.е.)';
            eraBtn.textContent = 'н.е.';
            currentMonthEl.appendChild(eraBtn);

            instance._eraBtn = eraBtn;
            instance._eraBC = instance.currentYear <= 0;

            function syncUI() {
                const { year, isBC } = jsYearToHistorical(instance.currentYear);
                instance._eraBC = isBC;
                eraBtn.textContent = isBC ? 'п.н.е.' : 'н.е.';
                eraBtn.classList.toggle('is-bc', isBC);
                if (document.activeElement !== yearInput || yearInput.value !== String(year)) {
                    yearInput.value = String(year);
                }
            }

            instance._syncHistoricalUI = syncUI;

            function applyHistoricalYear(histYear, isBC, updateSelected) {
                const clamped = Math.max(1, Math.min(isBC ? MAX_BC_YEAR : MAX_AD_YEAR, histYear));
                const newJsYear = historicalToJsYear(clamped, isBC);
                instance._eraBC = isBC;
                instance.changeYear(newJsYear);
                if (updateSelected && instance.selectedDates && instance.selectedDates.length > 0) {
                    const updated = new Date(instance.selectedDates[0].getTime());
                    updated.setFullYear(newJsYear);
                    instance.setDate(updated, true);
                }
                syncUI();
            }

            // Era button click: toggle AD <-> BC keeping same historical year number
            eraBtn.addEventListener('click', function (e) {
                e.preventDefault();
                e.stopPropagation();
                const currentHist = jsYearToHistorical(instance.currentYear);
                const nextBC = !currentHist.isBC;
                applyHistoricalYear(currentHist.year, nextBC, true);
            });

            // Intercept direct typing in Flatpickr's year input in capture phase
            // so BC years (e.g. typing "500" while in п.н.е. mode) stay BC instead of jumping to 500 AD
            yearInput.addEventListener('input', function (e) {
                const raw = yearInput.value.trim();
                if (!raw || raw === '-') return;
                const parsed = parseInt(raw, 10);
                if (isNaN(parsed) || parsed === 0) return;

                if (parsed < 0) {
                    e.stopImmediatePropagation();
                    applyHistoricalYear(Math.abs(parsed), true, false);
                } else if (instance._eraBC) {
                    e.stopImmediatePropagation();
                    applyHistoricalYear(parsed, true, false);
                }
            }, true);

            // Intercept Flatpickr's year spinner arrows (up/down) when in BC mode
            const numWrapper = yearInput.closest('.numInputWrapper');
            if (numWrapper) {
                const arrowUp = numWrapper.querySelector('.arrowUp');
                const arrowDown = numWrapper.querySelector('.arrowDown');

                if (arrowUp) {
                    arrowUp.addEventListener('click', function (e) {
                        if (!instance._eraBC) return;
                        e.preventDefault();
                        e.stopImmediatePropagation();
                        const { year } = jsYearToHistorical(instance.currentYear);
                        applyHistoricalYear(year + 1, true, false);
                    }, true);
                }

                if (arrowDown) {
                    arrowDown.addEventListener('click', function (e) {
                        if (!instance._eraBC) return;
                        e.preventDefault();
                        e.stopImmediatePropagation();
                        const { year } = jsYearToHistorical(instance.currentYear);
                        if (year > 1) {
                            applyHistoricalYear(year - 1, true, false);
                        } else {
                            // 1 BC -> 1 AD (skip year 0)
                            applyHistoricalYear(1, false, false);
                        }
                    }, true);
                }
            }

            // Also prevent arrowDown in AD year 1 from landing on year 0 -> jump to 1 BC
            if (numWrapper) {
                const arrowDown = numWrapper.querySelector('.arrowDown');
                if (arrowDown) {
                    arrowDown.addEventListener('click', function (e) {
                        if (instance._eraBC) return;
                        if (instance.currentYear === 1) {
                            e.preventDefault();
                            e.stopImmediatePropagation();
                            applyHistoricalYear(1, true, false);
                        }
                    }, true);
                }
            }

            syncUI();
        }

        const defaultLocale = (typeof global.SerbianCyrillic !== 'undefined') ? global.SerbianCyrillic : 'sr';

        const fpConfig = Object.assign({
            enableTime: true,
            dateFormat: 'Y-m-d H:i',
            time_24hr: true,
            locale: defaultLocale,
            allowInput: true,
            disableMobile: true
        }, opts, {
            formatDate: function (dateObj) {
                return formatForInput(dateObj);
            },
            parseDate: function (dateStr) {
                return parseInput(dateStr, { strict: strict });
            },
            onReady: function (selectedDates, dateStr, instance) {
                attachEraControls(instance);
                if (instance._syncHistoricalUI) instance._syncHistoricalUI();
                if (typeof userOnReady === 'function') userOnReady.call(this, selectedDates, dateStr, instance);
            },
            onOpen: function (selectedDates, dateStr, instance) {
                attachEraControls(instance);
                // Re-parse current input value if user typed a BC date manually before opening
                const currentVal = instance.input ? instance.input.value.trim() : '';
                if (currentVal) {
                    const parsed = parseInput(currentVal, { strict: false });
                    if (parsed) {
                        instance.jumpToDate(parsed, false);
                    }
                }
                if (instance._syncHistoricalUI) instance._syncHistoricalUI();
                if (typeof userOnOpen === 'function') userOnOpen.call(this, selectedDates, dateStr, instance);
            },
            onChange: function (selectedDates, dateStr, instance) {
                if (instance._syncHistoricalUI) instance._syncHistoricalUI();
                if (typeof userOnChange === 'function') userOnChange.call(this, selectedDates, dateStr, instance);
            },
            onYearChange: function (selectedDates, dateStr, instance) {
                if (instance._syncHistoricalUI) instance._syncHistoricalUI();
                if (typeof userOnYearChange === 'function') userOnYearChange.call(this, selectedDates, dateStr, instance);
            },
            onMonthChange: function (selectedDates, dateStr, instance) {
                if (instance._syncHistoricalUI) instance._syncHistoricalUI();
                if (typeof userOnMonthChange === 'function') userOnMonthChange.call(this, selectedDates, dateStr, instance);
            }
        });

        // Resolve elements (supports CSS selector, DOM element, NodeList, or jQuery object)
        let elements = [];
        if (typeof target === 'string') {
            elements = Array.from(document.querySelectorAll(target));
        } else if (target && target.jquery) {
            elements = target.toArray();
        } else if (target instanceof Element) {
            elements = [target];
        } else if (target && typeof target.length === 'number') {
            elements = Array.from(target);
        }

        const instances = elements.map(function (el) {
            // Destroy existing flatpickr if re-initializing
            if (el._flatpickr) {
                el._flatpickr.destroy();
            }
            const inst = global.flatpickr(el, fpConfig);

            if (validateOnBlur && !el.dataset.historicalBlurBound) {
                el.dataset.historicalBlurBound = '1';
                el.addEventListener('blur', function () {
                    const val = el.value.trim();
                    if (!val) {
                        el.style.borderColor = '';
                        return;
                    }
                    const parsed = parseInput(val, { strict: strict });
                    if (!parsed) {
                        el.style.borderColor = 'red';
                    } else {
                        el.style.borderColor = '';
                        // Normalize manual BC input like "-500-03-15 00:00" to canonical "0500-03-15 00:00 п.н.е."
                        const formatted = formatForInput(parsed);
                        if (formatted && el.value !== formatted) {
                            el.value = formatted;
                            el.dispatchEvent(new Event('change', { bubbles: true }));
                        }
                    }
                });
            }

            return inst;
        });

        return instances.length === 1 ? instances[0] : instances;
    }

    global.HistoricalDate = {
        MAX_BC_YEAR: MAX_BC_YEAR,
        MAX_AD_YEAR: MAX_AD_YEAR,
        historicalToJsYear: historicalToJsYear,
        jsYearToHistorical: jsYearToHistorical,
        parseInput: parseInput,
        parseAny: parseAny,
        formatForInput: formatForInput,
        formatForDisplay: formatForDisplay,
        formatForPlayback: formatForPlayback,
        compare: compare
    };

    global.initHistoricalFlatpickr = initHistoricalFlatpickr;
})(window);
