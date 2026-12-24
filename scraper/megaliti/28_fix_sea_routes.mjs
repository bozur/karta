import fs from 'node:fs';

const fc = JSON.parse(fs.readFileSync('c:/karta/data/troja.geojson', 'utf8'));

for (const f of fc.features) {
  const opis = f.properties?.opis || '';

  // Clarify Тројан / Тројанске планине near Skadar
  if (opis.startsWith('Тројан – планински врх на Проклетијама')) {
    f.properties.opis = 'Тројан / Тројанске планине (Проклетије) – планински масив и врх (2.194 м) на граници Црне Горе и Албаније, недалеко од Скадра.';
  }

  // Fix 1: Поход Ахејаца (100% open Aegean sea: Argolic Gulf -> Kafireas Strait -> east of Lemnos -> Dardanelles)
  if (opis.startsWith('Поход Ахејаца')) {
    f.geometry.coordinates = [
      [22.80, 37.55], [22.92, 37.28], [23.15, 37.18], [24.05, 37.45],
      [24.65, 37.98], [25.00, 38.80], [25.55, 39.65], [26.10, 40.00]
    ];
  }

  // Fix 2: Одисејев повратак (100% open sea: west of Lemnos -> Kafireas Strait -> south of Malea -> Messina -> Ionian -> Ithaca)
  if (opis.startsWith('Одисејев повратак (средоземна')) {
    f.geometry.coordinates = [
      [26.10, 40.00], [25.85, 40.40], [25.55, 40.82], [25.15, 40.30], [24.75, 39.65],
      [24.62, 38.70], [24.65, 38.05], [24.15, 37.45], [23.55, 36.45], [23.25, 36.32],
      [20.20, 35.60], [16.50, 36.10], [15.45, 36.60], [15.65, 38.22],
      [15.63, 37.82], [16.10, 37.70], [16.85, 38.20], [19.40, 38.40], [20.48, 38.65], [20.68, 38.43]
    ];
  }

  // Fix 3: Јадранска путања (staying strictly west of Corfu & Lefkada)
  if (opis.startsWith('Одисејев повратак (јадранска')) {
    f.geometry.coordinates = [
      [17.687, 43.064], [17.44, 43.02], [17.15, 42.99], [16.85, 42.94], [17.52, 42.79],
      [16.26, 42.39], [18.90, 40.40], [19.40, 39.80], [20.15, 39.15], [20.48, 38.68], [20.68, 38.43]
    ];
  }

  // Fix 4: Скадар путања (strictly west of Corfu & Lefkada, open sea)
  if (opis.startsWith('Пловна путања Итака')) {
    f.geometry.coordinates = [
      [20.68, 38.43], [20.48, 38.68], [20.15, 39.15], [19.40, 39.80],
      [19.05, 40.45], [19.22, 41.30], [19.37, 41.86], [19.494, 42.047]
    ];
  }

  // Fix 5: Епир – Итака (strictly through Corfu channel, never touching Corfu or Lefkada)
  if (opis.startsWith('Пловна путања Бутринт')) {
    f.geometry.coordinates = [
      [20.00, 39.74], [20.01, 39.55], [20.18, 39.20], [20.48, 38.68], [20.68, 38.43]
    ];
  }

  // Fix 6: Атлантска путања (strictly south of Kefalonia into Ithaca channel)
  if (opis.startsWith('Атлантска путања')) {
    f.geometry.coordinates = [
      [0.35, 52.95], [1.85, 52.40], [1.45, 51.05], [-1.50, 49.90], [-5.20, 48.60],
      [-7.50, 45.50], [-9.60, 43.20], [-9.60, 38.70], [-9.20, 36.80], [-5.60, 35.95],
      [-1.00, 36.60], [5.50, 37.80], [11.50, 37.50], [15.00, 36.50], [18.50, 37.35],
      [20.88, 38.05], [20.76, 38.35], [20.68, 38.43]
    ];
  }
}

fs.writeFileSync('c:/karta/data/troja.geojson', JSON.stringify(fc, null, 2), 'utf8');
console.log('Fixed all sea routes & Trojan mountain label in data/troja.geojson');
