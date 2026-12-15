require('dotenv').config({ quiet: true });
const mongoose = require('mongoose');

const VEHICLES_COLLECTION = 'kendaraans';
const RECORDS_COLLECTION = 'parkingrecords';
const VEHICLE_INDEX = 'jenisKendaraan_1';

async function main() {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI belum diatur di .env');
  }

  await mongoose.connect(process.env.MONGODB_URI);
  const database = mongoose.connection.db;
  const collections = await database.listCollections({}, { nameOnly: true }).toArray();
  const collectionNames = new Set(collections.map((collection) => collection.name));

  if (!collectionNames.has(VEHICLES_COLLECTION)) {
    console.log(`Koleksi ${VEHICLES_COLLECTION} belum ada; migrasi katalog kendaraan dilewati.`);
    return;
  }

  const vehicles = database.collection(VEHICLES_COLLECTION);
  const records = collectionNames.has(RECORDS_COLLECTION)
    ? database.collection(RECORDS_COLLECTION)
    : null;

  for (const index of await vehicles.indexes()) {
    if (index.name === '_id_') continue;
    if (Object.keys(index.key).some((field) => ['jenisKendaraan', 'warna'].includes(field))) {
      await vehicles.dropIndex(index.name);
      console.log(`Indeks lama ${index.name} dihapus.`);
    }
  }

  const allVehicles = await vehicles.find({}).sort({ _id: 1 }).toArray();
  const groups = new Map();
  for (const vehicle of allVehicles) {
    if (typeof vehicle.jenisKendaraan !== 'string' || !vehicle.jenisKendaraan.trim()) {
      throw new Error(`Kendaraan ${vehicle._id} tidak memiliki jenisKendaraan yang valid.`);
    }

    const name = vehicle.jenisKendaraan.trim();
    const key = name.toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ ...vehicle, jenisKendaraan: name });
  }

  for (const group of groups.values()) {
    const canonical = group[0];
    await vehicles.updateOne(
      { _id: canonical._id },
      { $set: { jenisKendaraan: canonical.jenisKendaraan }, $unset: { warna: '' } }
    );

    for (const duplicate of group.slice(1)) {
      if (records) {
        await records.updateMany(
          {
            $or: [
              { kendaraanId: duplicate._id },
              { 'kendaraan.kendaraanId': duplicate._id },
            ],
          },
          {
            $set: {
              kendaraanId: canonical._id,
              'kendaraan.kendaraanId': canonical._id,
              'kendaraan.jenisKendaraan': canonical.jenisKendaraan,
            },
            $unset: { 'kendaraan.warna': '' },
          }
        );
      }
      await vehicles.deleteOne({ _id: duplicate._id });
      console.log(`Jenis duplikat "${duplicate.jenisKendaraan}" digabung ke "${canonical.jenisKendaraan}".`);
    }

    if (records) {
      await records.updateMany(
        {
          $or: [
            { kendaraanId: canonical._id },
            { 'kendaraan.kendaraanId': canonical._id },
          ],
        },
        {
          $set: {
            'kendaraan.kendaraanId': canonical._id,
            'kendaraan.jenisKendaraan': canonical.jenisKendaraan,
          },
          $unset: { 'kendaraan.warna': '' },
        }
      );
    }
  }

  await vehicles.createIndex(
    { jenisKendaraan: 1 },
    {
      unique: true,
      name: VEHICLE_INDEX,
      collation: { locale: 'en', strength: 2 },
    }
  );
  console.log('Migrasi selesai: jenis kendaraan unik tanpa warna; referensi riwayat parkir dipertahankan.');
}

main()
  .catch((err) => {
    console.error(`Migrasi katalog kendaraan gagal: ${err.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
