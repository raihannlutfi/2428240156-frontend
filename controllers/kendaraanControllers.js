const Kendaraan = require('../models/kendaraanModel');
const ParkingRecord = require('../models/parkingRecordsModel');
const mongoose = require('mongoose');
const { errorHttp } = require('../middlewares/errorHandler');

exports.create = async (req, res) => {
  try {
    if (typeof req.body.jenisKendaraan !== 'string' || !req.body.jenisKendaraan.trim()) {
      return res.status(400).json({ message: 'jenisKendaraan wajib diisi' });
    }

    const kendaraan = await Kendaraan.create({
      jenisKendaraan: req.body.jenisKendaraan.trim(),
    });
    res.status(201).json(kendaraan);
  } catch (err) {
    if (err.code === 11000 && err.keyPattern?.jenisKendaraan) {
      const jenis = req.body.jenisKendaraan;
      return res.status(409).json({
        message: `Jenis kendaraan "${jenis}" sudah terdaftar.`,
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
    filter.jenisKendaraan = String(req.query.jenisKendaraan).trim();
  }
  const data = await Kendaraan.find(filter).collation({ locale: 'en', strength: 2 }).sort({ jenisKendaraan: 1 });
  res.json(data);
};

exports.remove = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw errorHttp(400, 'ID kendaraan tidak valid');
  }

  const kendaraan = await Kendaraan.findById(req.params.id);
  if (!kendaraan) throw errorHttp(404, 'Kendaraan tidak ditemukan');

  const dipakai = await ParkingRecord.exists({
    $or: [
      { kendaraanId: kendaraan._id },
      { 'kendaraan.kendaraanId': kendaraan._id },
    ],
  });
  if (dipakai) {
    throw errorHttp(409, 'Kendaraan tidak dapat dihapus karena sudah digunakan pada catatan parkir');
  }

  await kendaraan.deleteOne();
  res.status(204).send();
};