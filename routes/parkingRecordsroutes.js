// const express = require('express');
// const router = express.Router();
// const parkingRecordsController = require('../controllers/parkingRecordsController');
// const cekApiKey = require('../middlewares/cekApiKey');

// router.get('/', parkingRecordsController.getAll);
// router.get('/:id', parkingRecordsController.getById);
// router.post('/', cekApiKey, parkingRecordsController.create);
// router.put('/:id', cekApiKey, parkingRecordsController.update);
// router.delete('/:id', cekApiKey, parkingRecordsController.remove);

// module.exports = router;

const express = require('express');
const router = express.Router();
const c = require('../controllers/parkingRecordsController');
const verifyToken = require('../middlewares/verifyToken');
const hanyaRole = require('../middlewares/hanyaRole');

router.get('/', c.getAll);
router.get('/my-vehicles', verifyToken, hanyaRole('user', 'admin'), c.getMyVehicles);
router.get('/:id', c.getById);
// user dan admin
router.post('/', verifyToken, hanyaRole('user', 'admin'), c.create);
router.put('/:id', verifyToken, hanyaRole('user', 'admin'), c.update);

// admin saja
router.delete('/:id', verifyToken, hanyaRole('admin'), c.remove);

module.exports = router;