const express = require('express');
const router = express.Router();
const c = require('../controllers/kendaraanControllers');
const verifyToken = require('../middlewares/verifyToken');
const hanyaRole = require('../middlewares/hanyaRole');

router.get('/', c.getAll);
router.post('/', verifyToken, hanyaRole('admin'), c.create);
router.delete('/:id', verifyToken, hanyaRole('admin'), c.remove);

module.exports = router;