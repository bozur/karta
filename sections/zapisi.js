// Zapisi (Records/Documents) section functionality

$(document).ready(function () {
    console.log('Zapisi section loaded');
    initializeZapisi();
});

function initializeZapisi() {
    const accordion = $('#zapisi_accordion');
    if (accordion.data('initialized')) {
        return;
    }
    accordion.data('initialized', true);

    console.log('Initializing zapisi section...');

    const currentUser = sessionStorage.getItem('username') || 'TestUser';
    $('#unos_korisnik').val(currentUser);

    loadThemes();

    $('#unos_file').off('change').on('change', function () {
        const fileName = $(this).val().split('\\').pop();
        $(this).next('.custom-file-label')
            .text(fileName || 'запис није изабран')
            .attr('title', fileName || '');
    });

    $('#zapisi_unos_form').off('submit').on('submit', function (e) {
        e.preventDefault();
        handleFileUpload();
    });

    $('#zapisi_trazi_form').off('submit').on('submit', function (e) {
        e.preventDefault();
        handleSearch();
    });

    $('#zapisi_trazi_reset').off('click').on('click', function () {
        $('#zapisi_trazi_form')[0].reset();
        $(this).hide();
        loadLatestZapisi();
    });

    // Initialize character counters and paste-truncation warnings
    bindZapisCharCounter('#unos_naziv', '#unos_naziv_counter', 255);
    bindZapisCharCounter('#unos_opis', '#unos_opis_counter', 500);
    bindZapisCharCounter('#unos_tagovi', '#unos_tagovi_counter', 255);

    // Load latest 10 records automatically on tab open
    loadLatestZapisi();
}

function bindZapisCharCounter(inputSelector, counterSelector, maxLen) {
    const input = $(inputSelector);
    const counter = $(counterSelector);
    if (input.length === 0 || counter.length === 0) return;

    function updateCounter(truncated) {
        const len = (input.val() || '').length;
        if (truncated) {
            counter.css('color', '#d9534f').text(`${len} / ${maxLen} — текст је скраћен на ${maxLen} карактера`);
        } else if (len >= maxLen) {
            counter.css('color', 'darkorange').text(`${len} / ${maxLen} (достигнут максимум)`);
        } else {
            counter.css('color', '').text(`${len} / ${maxLen}`);
        }
    }

    input.off('input.charcount').on('input.charcount', function () {
        updateCounter(false);
    });

    input.off('paste.charcount').on('paste.charcount', function (e) {
        const clipboardData = (e.originalEvent && e.originalEvent.clipboardData) || window.clipboardData;
        const pastedText = clipboardData ? clipboardData.getData('text') : '';
        const el = this;
        const currentLen = (el.value || '').length;
        const selectedLen = (el.selectionEnd || 0) - (el.selectionStart || 0);
        const projectedLen = currentLen - selectedLen + pastedText.length;
        if (projectedLen > maxLen) {
            setTimeout(() => updateCounter(true), 0);
        }
    });

    updateCounter(false);
}

window.initZapisiSection = initializeZapisi;

function loadThemes() {
    fetch('/api/v2/themes')
        .then(response => response.json())
        .then(data => {
            const themes = data.themes;
            const unosSelect = $('#unos_tema');
            const traziSelect = $('#trazi_tema');

            unosSelect.find('option:not(:first)').remove();
            traziSelect.find('option:not(:first)').remove();

            themes.forEach(theme => {
                const id = theme.id || theme.ID;
                const naziv = theme.naziv || theme.NAZIV;
                if (id && naziv) {
                    unosSelect.append(`<option value="${id}">${naziv}</option>`);
                    traziSelect.append(`<option value="${id}">${naziv}</option>`);
                } else {
                    console.warn('Invalid theme object:', theme);
                }
            });
        })
        .catch(error => {
            console.error('Error loading themes:', error);
        });
}

function handleFileUpload() {
    const formData = new FormData($('#zapisi_unos_form')[0]);
    const errorDiv = $('#unos_error');
    const spinner = $('#unos_cekanje');

    errorDiv.hide().text('');
    $('#zapisi_unos_form .form-control, #zapisi_unos_form .custom-file-input, #zapisi_unos_form textarea').css('border-color', '');

    let isValid = true;
    let errorMessage = '';

    if (!$('#unos_naziv').val().trim()) {
        $('#unos_naziv').css('border-color', 'red');
        errorMessage = 'попуните поље (назив)';
        isValid = false;
    } else if ($('#unos_naziv').val().length > 255) {
        $('#unos_naziv').css('border-color', 'red');
        errorMessage = 'назив може имати највише 255 карактера';
        isValid = false;
    }

    if (!$('#unos_tema').val()) {
        $('#unos_tema').css('border-color', 'red');
        errorMessage = errorMessage || 'изаберите (тема)';
        isValid = false;
    }

    if (!$('#unos_opis').val().trim()) {
        $('#unos_opis').css('border-color', 'red');
        errorMessage = errorMessage || 'попуните поље (опис)';
        isValid = false;
    } else if ($('#unos_opis').val().length > 500) {
        $('#unos_opis').css('border-color', 'red');
        errorMessage = errorMessage || 'опис може имати највише 500 карактера';
        isValid = false;
    }

    if (!$('#unos_tagovi').val().trim()) {
        $('#unos_tagovi').css('border-color', 'red');
        errorMessage = errorMessage || 'попуните поље (тагови)';
        isValid = false;
    } else if ($('#unos_tagovi').val().length > 255) {
        $('#unos_tagovi').css('border-color', 'red');
        errorMessage = errorMessage || 'тагови могу имати највише 255 карактера';
        isValid = false;
    }

    const fileInput = $('#unos_file')[0];
    if (fileInput.files.length === 0) {
        $('#unos_file').css('border-color', 'red');
        errorMessage = errorMessage || 'запис није изабран';
        isValid = false;
    }

    if (!isValid) {
        errorDiv.text(errorMessage).show();
        return;
    }

    const file = fileInput.files[0];
    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
    const allowedExtensions = ['.pdf', '.jpg', '.jpeg', '.png'];
    const fileExtension = '.' + file.name.split('.').pop().toLowerCase();

    if (!allowedTypes.includes(file.type) && !allowedExtensions.includes(fileExtension)) {
        errorDiv.text('Дозвољене врсте записа су: PDF, JPG, PNG').show();
        $('#unos_file').css('border-color', 'red');
        return;
    }

    spinner.css('visibility', 'visible');

    // Show virus check message in the error div (left of button)
    errorDiv.css('color', 'orange').text('Провјера на вирусе ... ово може потрајати 1 min.').show();

    fetch('/api/zapisi/upload', {
        method: 'POST',
        body: formData
    })
        .then(response => response.json())
        .then(data => {
            spinner.css('visibility', 'hidden');
            if (data.success) {
                // Show success message in the error div (styled green)
                errorDiv.css('color', 'green').text(data.message || 'запис је учитан').show(); /**/
                $('#zapisi_unos_form')[0].reset();
                $('#unos_korisnik').val(sessionStorage.getItem('username') || 'TestUser');
                $('.custom-file-label').text('запис није изабран').attr('title', '');
                $('#unos_naziv_counter').css('color', '').text('0 / 255');
                $('#unos_opis_counter').css('color', '').text('0 / 500');
                $('#unos_tagovi_counter').css('color', '').text('0 / 255');

                // Hide success message after 3 seconds
                setTimeout(() => {
                    errorDiv.hide().css('color', 'orange');
                }, 3000);

                // Refresh latest records if no search filters are active
                if (!hasZapisiFilters()) {
                    loadLatestZapisi();
                }
            } else {
                errorDiv.css('color', 'orange').text(data.error || 'Грешка при додавању фајла').show();
            }
        })
        .catch(error => {
            spinner.css('visibility', 'hidden');
            console.error('Error:', error);
            errorDiv.css('color', 'orange').text('Грешка при комуникацији са сервером').show();
        });
}

function hasZapisiFilters() {
    return Boolean(
        ($('#trazi_naziv').val() || '').trim() ||
        $('#trazi_tema').val() ||
        ($('#trazi_korisnik').val() || '').trim() ||
        ($('#trazi_opis').val() || '').trim() ||
        ($('#trazi_tagovi').val() || '').trim()
    );
}

function loadLatestZapisi() {
    const errorDiv = $('#trazi_error');
    const spinner = $('#trazi_cekanje');

    errorDiv.hide().text('');
    spinner.css('visibility', 'visible');

    fetch('/api/zapisi/search', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ limit: 10 })
    })
        .then(response => response.json())
        .then(data => {
            spinner.css('visibility', 'hidden');
            if (data.success) {
                displaySearchResults(data.results, 'Последњих 10 записа');
            } else {
                errorDiv.text(data.error || 'Грешка при учитавању записа').show();
            }
        })
        .catch(error => {
            spinner.css('visibility', 'hidden');
            console.error('Error:', error);
            errorDiv.text('Грешка при учитавању записа').show();
        });
}

function handleSearch() {
    const searchData = {
        naziv: $('#trazi_naziv').val(),
        tema_id: $('#trazi_tema').val(),
        korisnik: $('#trazi_korisnik').val(),
        opis: $('#trazi_opis').val(),
        tagovi: $('#trazi_tagovi').val()
    };

    const filtered = hasZapisiFilters();
    const errorDiv = $('#trazi_error');
    const spinner = $('#trazi_cekanje');
    $('#zapisi_trazi_reset').toggle(filtered);

    errorDiv.hide().text('');
    spinner.css('visibility', 'visible');

    fetch('/api/zapisi/search', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(searchData)
    })
        .then(response => response.json())
        .then(data => {
            spinner.css('visibility', 'hidden');
            if (data.success) {
                const title = filtered
                    ? `Резултати претраге (${data.results.length})`
                    : `Сви записи (${data.results.length})`;
                displaySearchResults(data.results, title);
            } else {
                errorDiv.text(data.error || 'Грешка при претрази').show();
            }
        })
        .catch(error => {
            spinner.css('visibility', 'hidden');
            console.error('Error:', error);
            errorDiv.text('Грешка при претрази').show();
        });
}

function formatZapisFileSize(bytes) {
    const n = Number(bytes);
    if (!Number.isFinite(n) || n <= 0) return '';
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function getZapisTypeInfo(fileType) {
    const ft = String(fileType || '').toLowerCase();
    if (ft.includes('pdf')) {
        return { label: 'PDF', cls: 'zapis-type-pdf', icon: 'bi-file-earmark-pdf' };
    }
    if (ft.includes('image') || ft.includes('jpeg') || ft.includes('jpg') || ft.includes('png')) {
        const label = ft.includes('png') ? 'PNG' : 'JPG';
        return { label, cls: 'zapis-type-img', icon: 'bi-file-earmark-image' };
    }
    return { label: 'ДОК', cls: 'zapis-type-other', icon: 'bi-file-earmark-text' };
}

function formatZapisDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return `${dd}.${mm}.${d.getFullYear()}.`;
}

function filterZapisiByTag(tagText) {
    const clean = String(tagText || '').trim();
    if (!clean) return;
    $('#zapisi_trazi_form')[0].reset();
    $('#trazi_tagovi').val(clean);
    $('#zapisi_trazi_sadrzaj').collapse('show');
    handleSearch();
}

function displaySearchResults(results, titleText) {
    const resultsBody = $('#zapisi_results_body');
    const resultsContainer = $('#zapisi_results');
    const resultsTitle = $('#zapisi_results_title');

    resultsBody.empty();

    if (titleText) {
        resultsTitle.text(titleText).show();
    } else {
        resultsTitle.hide().text('');
    }

    if (results.length === 0) {
        resultsBody.append(`
            <div style="padding: 12px; text-align: center; color: #666;">
                Нема резултата.
            </div>
        `);
    } else {
        results.forEach(result => {
            const item = $('<div class="zapis-item"></div>');
            const header = $('<div class="zapis-item-header"></div>');
            const titleWrap = $('<div class="zapis-item-title-wrap"></div>');

            const typeInfo = getZapisTypeInfo(result.file_type);
            const typeBadge = $(`<span class="zapis-type-badge ${typeInfo.cls}"><i class="bi ${typeInfo.icon}"></i> ${typeInfo.label}</span>`);

            const link = $('<a href="#" class="zapis-link"></a>')
                .text(result.naziv || '')
                .on('click', function (e) {
                    e.preventDefault();
                    viewZapis(result.id);
                });

            const idBadge = $('<span class="zapis-id-badge"></span>')
                .text(`#${result.id}`)
                .attr('title', `ИД записа: ${result.id}`);

            const meta = $('<div class="zapis-item-meta"></div>');
            meta.append(idBadge, typeBadge);
            if (result.tema) {
                meta.append($('<span class="zapis-meta-chip"></span>').append('<i class="bi bi-folder2"></i> ', document.createTextNode(result.tema)));
            }
            const sizeStr = formatZapisFileSize(result.file_size);
            if (sizeStr) {
                meta.append($('<span class="zapis-meta-chip"></span>').append('<i class="bi bi-hdd"></i> ', document.createTextNode(sizeStr)));
            }
            const dateStr = formatZapisDate(result.created_at);
            if (dateStr) {
                meta.append($('<span class="zapis-meta-chip"></span>').append('<i class="bi bi-calendar3"></i> ', document.createTextNode(dateStr)));
            }
            const evCount = parseInt(result.event_count, 10) || 0;
            if (evCount > 0) {
                meta.append(
                    $('<span class="zapis-meta-chip" style="color:#8a5200;font-weight:600;" title="Број повезаних одобрених догађаја"></span>')
                        .append('<i class="bi bi-link-45deg"></i> ', document.createTextNode(`${evCount} дог.`))
                );
            }
            item.append(meta);

            titleWrap.append(link);
            header.append(titleWrap);
            item.append(header);

            if (result.opis) {
                const opis = $('<div class="zapis-item-opis"></div>').text(result.opis);
                item.append(opis);
            }

            if (result.tagovi) {
                const tags = String(result.tagovi)
                    .split(',')
                    .map(t => t.trim())
                    .filter(Boolean)
                    .slice(0, 8);
                if (tags.length > 0) {
                    const tagsRow = $('<div class="zapis-item-tags"></div>');
                    tags.forEach(t => {
                        const chip = $('<button type="button" class="zapis-tag-btn"></button>')
                            .text(`#${t}`)
                            .attr('title', `Филтрирај по тагу: ${t}`)
                            .on('click', function () {
                                filterZapisiByTag(t);
                            });
                        tagsRow.append(chip);
                    });
                    item.append(tagsRow);
                }
            }

            resultsBody.append(item);
        });
    }

    resultsContainer.show();
}

function viewZapis(id) {
    console.log('Downloading zapis with ID:', id);
    window.open(`/api/zapisi/${id}`, '_blank');
}
