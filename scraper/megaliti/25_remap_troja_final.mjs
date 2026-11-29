import fs from 'node:fs';

// Remap existing data/troja.geojson to the new 100% orthogonal schema:
// razred: 0=Троја, 1=назив, 2=природна одлика, 3=археолошки траг, 4=путања
// vrsta:  0=стварно на терену, 1=реконструкција
// podvrsta: '' (празно)
const fc = JSON.parse(fs.readFileSync('c:/karta/data/troja.geojson', 'utf8'));

for (const feat of fc.features) {
  const oldVrsta = feat.properties.vrsta; // was 0=Троја, 1=назив, 2=природна одлика, 3=археолошки траг, 4=путања
  const geomType = feat.geometry.type;
  const opis = feat.properties.opis || '';

  const newRazred = oldVrsta; // exact 1-to-1 match!
  // Determine vrsta: 0=стварно на терену, 1=реконструкција
  let newVrsta = '0';
  if (geomType === 'LineString' || geomType === 'Polygon') {
    newVrsta = '1'; // routes, ancient tribe areas, 100m sea contour are reconstructions
  } else if (/Излазак Сунца|Подунавско-панонски кандидат/i.test(opis)) {
    newVrsta = '1';
  }

  feat.properties.razred = newRazred;
  feat.properties.vrsta = newVrsta;
  feat.properties.podvrsta = '';
}

fs.writeFileSync('c:/karta/data/troja.geojson', JSON.stringify(fc, null, 2), 'utf8');
console.log('Remapped data/troja.geojson:', fc.features.length, 'features');
