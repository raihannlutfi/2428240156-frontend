
const mongoose = require('mongoose');

const kendaraanSchema = new mongoose.Schema({
  jenisKendaraan: {
    type: String,
    required: [true, 'jenisKendaraan wajib diisi'],
    trim: true,
    maxlength: [50, 'jenisKendaraan maksimal 50 karakter'],
  },
});

kendaraanSchema.index(
  { jenisKendaraan: 1 },
  {
    unique: true,
    name: 'jenisKendaraan_1',
    collation: { locale: 'en', strength: 2 },
  }
);

module.exports = mongoose.model('Kendaraan', kendaraanSchema);