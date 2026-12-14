const Kendaraan = require('../models/kendaraanModel');

exports.create = async (req, res) => {
  try {
    const kendaraan = await Kendaraan.create(req.body);
    res.status(201).json(kendaraan);
  } catch (err) {
    if (err.code === 11000 && err.keyPattern?.jenisKendaraan && err.keyPattern?.warna) {
      const jenis = req.body.jenisKendaraan;
      const warna = req.body.warna;
      return res.status(409).json({
        message: `Jenis kendaraan "${jenis}" dengan warna "${warna}" sudah terdaftar.`,
      });
    }
    if (err.code === 11000 && err.keyPattern?.jenisKendaraan) {
      return res.status(409).json({
        message: 'Indeks lama masih aktif. Jalankan migrasi indeks kendaraan, lalu mulai ulang backend.',
      });
    }
    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: err.message });
    }
    throw err;
  }
};

exports.getAll = async (req, res) => {
  const filter = {};
  if (req.query.jenisKendaraan) {
    filter['jenisKendaraan'] = String(req.query.jenisKendaraan).trim();
  }
  if (req.query.kendaraan) {
    const kendaraan = await Kendaraan.findOne({ kode: String(req.query.kendaraan).toUpperCase() });
    // Kode kendaraan tidak dikenal -> hasil kosong ($in: [] tidak cocok dengan apa pun)
    filter.kendaraanId = kendaraan ? kendaraan._id : { $in: [] };
  }
  const data = await Kendaraan.find(filter);
  res.json(data);
};