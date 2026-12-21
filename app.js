require('dotenv').config();


const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');   // tambahkan di antara require lainnya

const logger = require('./middlewares/logger');
const { notFoundHandler, errorHandler } = require('./middlewares/errorHandler');

const parkingRecordsroutes = require('./routes/parkingRecordsroutes');
const kendaraanRoutes = require('./routes/kendaraanroutes');
const authRoutes = require('./routes/authRoutes'); 
const userRoutes = require('./routes/userRoutes'); 
 
const app = express();
const PORT = process.env.PORT || 3000;
let databaseConnection;

function connectToDatabase() {
  if (!process.env.MONGODB_URI) {
    return Promise.reject(new Error('MONGODB_URI belum diisi di environment'));
  }

  if (mongoose.connection.readyState === 1) {
    return Promise.resolve();
  }

  if (!databaseConnection) {
    databaseConnection = mongoose.connect(process.env.MONGODB_URI).catch((err) => {
      databaseConnection = null;
      throw err;
    });
  }

  return databaseConnection;
}
 
// ---------- Middleware global ----------
app.use(logger);
app.use(cors({
  origin: process.env.CORS_ORIGIN,
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
}));
app.use(express.json());
// Express 5: req.body bernilai undefined bila request tidak membawa body JSON
app.use((req, res, next) => {
  req.body ??= {};
  next();
});

app.use((req, res, next) => {
  if (!process.env.JWT_SECRET) {
    return next(new Error('JWT_SECRET belum diisi di environment'));
  }

  connectToDatabase().then(() => next()).catch(next);
});

// ---------- Route dasar ----------
app.get('/', (req, res) => {
  res.send('Server Express.js berjalan!');
});

// ---------- Route per modul ----------
app.use('/parking-records', parkingRecordsroutes);
app.use('/kendaraan', kendaraanRoutes);
app.use('/auth', authRoutes);  
app.use('/users', userRoutes);     
app.use('/api/parking-records', parkingRecordsroutes);
app.use('/api/kendaraan', kendaraanRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);

// ---------- Handler 404 dan error handler (paling bawah) ----------
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;

if (require.main === module) {
  if (!process.env.JWT_SECRET) {
    console.error('JWT_SECRET belum diisi di .env');
    process.exitCode = 1;
  } else {
    connectToDatabase()
      .then(() => {
        console.log('Terhubung ke MongoDB');
        app.listen(PORT, () => console.log(`Server berjalan di http://localhost:${PORT}`));
      })
      .catch((err) => {
        console.error('Gagal terhubung:', err.message);
        process.exitCode = 1;
      });
  }
}