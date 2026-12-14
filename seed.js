// seed.js
// Mengisi basis data dengan 3 kendaraan dan 25 catatan parkir. Aman dijalankan
// berulang: data lama dihapus dulu.
require('dotenv').config({ quiet: true });
const mongoose = require('mongoose');
const kendaraan = require('./models/kendaraanModel');
const parkingRecords = require('./models/parkingRecordsModel');

const DATA_KENDARAAN = [
  { jenisKendaraan: 'Sepeda Motor', warna: 'Hitam' },
  { jenisKendaraan: 'Mobil', warna: 'Putih' },
  { jenisKendaraan: 'Sepeda', warna: 'Merah' },
];

const PLAT_NOMOR = [
  'BA 1234 AA', 'BA 2345 AB', 'BA 3456 AC', 'BA 4567 AD', 'BA 5678 AE',
  'BA 6789 AF', 'BA 7890 AG', 'BA 8901 AH', 'BA 9012 AI', 'BA 1122 AJ',
  'BA 2233 AK', 'BA 3344 AL', 'BA 4455 AM', 'BA 5566 AN', 'BA 6677 AO',
  'BA 7788 AP', 'BA 8899 AQ', 'BA 9900 AR', 'BA 1020 AS', 'BA 2030 AT',
  'BA 3040 AU', 'BA 4050 AV', 'BA 5060 AW', 'BA 6070 AX', 'BA 7080 AY',
];

async function main() {
  await mongoose.connect(process.env.MONGODB_URI);

  const indexes = await kendaraan.collection.indexes();
  if (indexes.some((index) => index.name === 'platNomor_1')) {
    await kendaraan.collection.dropIndex('platNomor_1');
  }

  await kendaraan.deleteMany({});
  await parkingRecords.deleteMany({});

  const kendaraanData = await kendaraan.insertMany(DATA_KENDARAAN);
  const now = Date.now();

  const parkingRecordData = PLAT_NOMOR.map((platNomor, i) => {
    const dataKendaraan = DATA_KENDARAAN[i % DATA_KENDARAAN.length];
    const kendaraanId = kendaraanData[i % kendaraanData.length]._id;
    const waktuMasuk = new Date(now - (i + 1) * 60 * 60 * 1000);
    const masihParkir = i % 4 === 0;
    const waktuKeluar = masihParkir
      ? null
      : new Date(waktuMasuk.getTime() + ((i % 5) + 1) * 60 * 60 * 1000);

    return {
      platNomor,
      waktuMasuk,
      waktuKeluar,
      biaya: masihParkir ? 0 : ((i % 5) + 1) * 3000,
      kendaraan: {
        kendaraanId,
        jenisKendaraan: dataKendaraan.jenisKendaraan,
        warna: dataKendaraan.warna,
      },
      kendaraanId,
    };
  });
  await parkingRecords.insertMany(parkingRecordData);

  console.log(`Seed selesai: ${kendaraanData.length} kendaraan, ${parkingRecordData.length} catatan parkir`);
  await mongoose.disconnect();
}

main().catch((err) => { console.error(err.message); process.exit(1); });
