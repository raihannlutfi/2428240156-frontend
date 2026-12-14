
const mongoose = require('mongoose');

const kendaraanSchema = new mongoose.Schema({
  jenisKendaraan: { type: String, required: [true, 'jenisKendaraan wajib diisi'], trim: true },
  warna: { type: String, required: [true, 'warna wajib diisi'], trim: true },
});

kendaraanSchema.index(
  { jenisKendaraan: 1, warna: 1 },
  { unique: true, name: 'jenisKendaraan_1_warna_1' }
);

module.exports = mongoose.model('Kendaraan', kendaraanSchema);