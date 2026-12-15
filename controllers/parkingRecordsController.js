// const parkingRecordsModel = require('../models/parkingRecordsModel');
// const { errorHttp } = require('../middlewares/errorHandler');

// exports.getAll = (req, res) => {
//   const { jenisKendaraan } = req.query;
//   res.json(parkingRecordsModel.getAll(jenisKendaraan));
// };

// exports.getById = (req, res, next) => {
//   const id = parseInt(req.params.id);
//   const data = parkingRecordsModel.getById(id);
//   if (!data) return next(errorHttp(404, 'Data tidak ditemukan'));
//   res.json(data);
// };

// exports.create = (req, res, next) => {
//   const { platNomor, jenisKendaraan } = req.body;
//   if (!platNomor || !jenisKendaraan) return next(errorHttp(400, 'platNomor dan jenisKendaraan wajib diisi'));

//   const baru = parkingRecordsModel.create({ platNomor, jenisKendaraan, waktuMasuk: new Date().toISOString(), waktuKeluar: null, biaya: 0 });
//   res.status(201).json(baru);
// };

// exports.update = (req, res, next) => {
//   const id = parseInt(req.params.id);
//   const hasil = parkingRecordsModel.update(id, req.body);
//   if (!hasil) return next(errorHttp(404, 'Data tidak ditemukan'));
//   res.json(hasil);
// };

// exports.remove = (req, res, next) => {
//   const id = parseInt(req.params.id);
//   const berhasil = parkingRecordsModel.remove(id);
//   if (!berhasil) return next(errorHttp(404, 'Data tidak ditemukan'));
//   res.status(204).send();
// };

const parkingRecords = require('../models/parkingRecordsModel');
const Kendaraan = require('../models/kendaraanModel');
const { errorHttp } = require('../middlewares/errorHandler');
const mongoose = require('mongoose');
const TARIF_PER_JAM = 5000;
const MILIDETIK_PER_JAM = 60 * 60 * 1000;
const LIMIT_DEFAULT = 10;
const LIMIT_MAKS = 50;
const FIELD_SORT = ['platNomor', 'waktuMasuk', 'waktuKeluar', 'createdAt'];
const FIELD_BOLEH_DIPILIH = ['platNomor', 'waktuMasuk', 'waktuKeluar', 'biaya', 'kendaraan', 'kendaraanId'];

function angkaAman(nilai, bawaan, min, maks) {
  const n = parseInt(nilai, 10);
  if (Number.isNaN(n)) return bawaan;
  return Math.min(Math.max(n, min), maks);
}

function hitungBiaya(waktuMasuk, waktuKeluar) {
  const durasi = new Date(waktuKeluar).getTime() - new Date(waktuMasuk).getTime();
  if (!Number.isFinite(durasi) || durasi <= 0) return 0;
  return Math.floor(durasi / MILIDETIK_PER_JAM) * TARIF_PER_JAM;
}

exports.create = async (req, res) => {
  const platNomor = typeof req.body.platNomor === 'string'
    ? req.body.platNomor.trim().replace(/\s+/g, ' ').toUpperCase()
    : '';
  if (!platNomor) throw errorHttp(400, 'platNomor wajib diisi');

  const userId = req.user.id;
  const recordAktif = await parkingRecords.findOne({
    userId,
    platNomor,
    waktuKeluar: null,
  });
  if (recordAktif) {
    return res.json({ ...recordAktif.toObject(), alreadyActive: true });
  }

  let kendaraan;
  if (typeof req.body.jenisKendaraan === 'string' && req.body.jenisKendaraan.trim()) {
    const jenisKendaraan = req.body.jenisKendaraan.trim();
    if (jenisKendaraan.length > 50) {
      throw errorHttp(400, 'jenisKendaraan maksimal 50 karakter');
    }

    kendaraan = await Kendaraan.findOne({ jenisKendaraan })
      .collation({ locale: 'en', strength: 2 });

    if (!kendaraan) {
      try {
        kendaraan = await Kendaraan.create({ jenisKendaraan });
      } catch (err) {
        if (err.code !== 11000) throw err;
        kendaraan = await Kendaraan.findOne({ jenisKendaraan })
          .collation({ locale: 'en', strength: 2 });
        if (!kendaraan) throw err;
      }
    }
  } else if (mongoose.isValidObjectId(req.body.kendaraanId)) {
    kendaraan = await Kendaraan.findById(req.body.kendaraanId);
  }

  if (!kendaraan) {
    throw errorHttp(400, 'Masukkan jenis kendaraan yang valid (maksimal 50 karakter)');
  }

  const parkingRecord = await parkingRecords.create({
    platNomor,
    userId,
    waktuMasuk: new Date(),
    biaya: 0,
    kendaraanId: kendaraan._id,
    kendaraan: {
      kendaraanId: kendaraan._id,
      jenisKendaraan: kendaraan.jenisKendaraan,
    },
  });
  res.status(201).json(parkingRecord);
};

exports.getMyVehicles = async (req, res) => {
  const records = await parkingRecords.find({ userId: req.user.id })
    .select('platNomor kendaraan kendaraanId waktuKeluar')
    .populate('kendaraanId', 'jenisKendaraan')
    .sort({ createdAt: -1, _id: -1 })
    .lean();

  const vehiclesByPlate = new Map();
  for (const record of records) {
    const platNomor = record.platNomor?.trim().toUpperCase();
    if (!platNomor) continue;

    const existing = vehiclesByPlate.get(platNomor);
    const activeRecord = !record.waktuKeluar ? record : existing?.activeRecord;
    if (!existing) {
      vehiclesByPlate.set(platNomor, {
        platNomor,
        jenisKendaraan: record.kendaraan?.jenisKendaraan || record.kendaraanId?.jenisKendaraan || '',
        kendaraanId: record.kendaraanId?._id || record.kendaraan?.kendaraanId || '',
        activeRecord,
      });
    } else if (activeRecord) {
      existing.activeRecord = activeRecord;
    }
  }

  res.json([...vehiclesByPlate.values()]);
};

exports.getAll = async (req, res) => {
  const filter = {};
  if (req.query.jenisKendaraan) {
    filter['jenisKendaraan'] = String(req.query.jenisKendaraan).trim();
  }
  if (req.query.kendaraan) {
    const kendaraan = await Kendaraan.findOne({ kode: String(req.query.kendaraan).toUpperCase() });
    filter.kendaraanId = kendaraan ? kendaraan._id : { $in: [] };
  }

  const page = angkaAman(req.query.page, 1, 1, Number.MAX_SAFE_INTEGER);
  const limit = angkaAman(req.query.limit, LIMIT_DEFAULT, 1, LIMIT_MAKS);

  // Sorting: ?sort=nama (naik) atau ?sort=-nama (turun). Bawaan: terbaru dulu
  const sortParam = String(req.query.sort || '-createdAt');
  const arah = sortParam.startsWith('-') ? -1 : 1;
  const sortField = sortParam.replace(/^-/, '');
  if (!FIELD_SORT.includes(sortField)) {
    throw errorHttp(400, `sort hanya boleh: ${FIELD_SORT.join(', ')}`);
  }

    // Projection: ?fields=nama,nim
  let select = '';
  if (req.query.fields) {
    const fields = String(req.query.fields).split(',').map((f) => f.trim());
    if (!fields.every((f) => FIELD_BOLEH_DIPILIH.includes(f))) {
      throw errorHttp(400, `fields hanya boleh: ${FIELD_BOLEH_DIPILIH.join(', ')}`);
    }
    select = fields.join(' ');
  }

    const query = parkingRecords.find(filter)
    .select(select)
    .sort({ [sortField]: arah, _id: 1 })
    .skip((page - 1) * limit)
    .limit(limit);

  // populate() otomatis menambahkan kendaraanId ke hasil, jadi hanya dipanggil
  // bila kendaraanId memang diminta (atau bila tidak ada pemilihan field)
  if (!select || select.split(' ').includes('kendaraanId')) {
    query.populate('kendaraanId', 'jenisKendaraan');
  }

  const [documents, total, summary] = await Promise.all([
    query,
    parkingRecords.countDocuments(filter),
    parkingRecords.aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          totalBiaya: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $ne: [{ $ifNull: ['$waktuKeluar', null] }, null] },
                    { $ne: [{ $ifNull: ['$waktuMasuk', null] }, null] },
                  ],
                },
                {
                  $multiply: [
                    {
                      $max: [
                        0,
                        {
                          $floor: {
                            $divide: [
                              { $subtract: ['$waktuKeluar', '$waktuMasuk'] },
                              MILIDETIK_PER_JAM,
                            ],
                          },
                        },
                      ],
                    },
                    TARIF_PER_JAM,
                  ],
                },
                0,
              ],
            },
          },
          activeCount: {
            $sum: {
              $cond: [
                { $eq: [{ $ifNull: ['$waktuKeluar', null] }, null] },
                1,
                0,
              ],
            },
          },
        },
      },
    ]),
  ]);
  const data = documents.map((document) => {
    const record = document.toObject();
    if (record.waktuKeluar && record.waktuMasuk) {
      record.biaya = hitungBiaya(record.waktuMasuk, record.waktuKeluar);
    }
    return record;
  });
  const { totalBiaya = 0, activeCount = 0 } = summary[0] || {};

  res.json({
    data,
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
    totalBiaya,
    activeCount,
  });
};

exports.getById = async (req, res) => {
  const data = await parkingRecords.findById(req.params.id).populate('kendaraanId');
  if (!data) throw errorHttp(404, 'Data tidak ditemukan');
  const record = data.toObject();
  if (record.waktuKeluar && record.waktuMasuk) {
    record.biaya = hitungBiaya(record.waktuMasuk, record.waktuKeluar);
  }
  res.json(record);
};

exports.update = async (req, res) => {
  const record = await parkingRecords.findById(req.params.id);
  if (!record) throw errorHttp(404, 'Data tidak ditemukan');
  if (req.user.role !== 'admin' && String(record.userId) !== req.user.id) {
    throw errorHttp(403, 'Anda hanya dapat memperbarui catatan parkir milik sendiri');
  }
  if (record.waktuKeluar) throw errorHttp(409, 'Kendaraan ini sudah dicatat keluar');

  const waktuKeluar = new Date();
  const biaya = hitungBiaya(record.waktuMasuk, waktuKeluar);
  const data = await parkingRecords.findByIdAndUpdate(
    req.params.id,
    { waktuKeluar, biaya },
    { returnDocument: 'after', runValidators: true }
  );
  res.json(data);
};

exports.remove = async (req, res) => {
  const data = await parkingRecords.findByIdAndDelete(req.params.id);
  if (!data) throw errorHttp(404, 'Data tidak ditemukan');
  res.status(204).send();
};