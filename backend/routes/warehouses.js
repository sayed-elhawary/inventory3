const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const Warehouse = require('../models/Warehouse');
const Product = require('../models/Product');
const StockMovement = require('../models/StockMovement');
const AuditLog = require('../models/AuditLog');
const { protect, getCompanyId, tenantFilter } = require('../middleware/auth');
const transactional = require('../middleware/transaction');
router.use(protect);
const companyId = req => getCompanyId(req);
function allowed(req, permission) { return req.user.role === 'admin' || req.user.hasPermission(permission); }
function guard(permission) { return (req,res,next) => allowed(req,permission) ? next() : res.status(403).json({message:`ليس لديك الصلاحية المطلوبة: ${permission}`}); }
async function getDefault(company, userId) {
  let warehouse = await Warehouse.findOne({ company, isDefault:true, isActive:true });
  if (!warehouse) {
    warehouse = await Warehouse.findOne({ company, isActive:true }).sort({ createdAt:1 });
    if (!warehouse) warehouse = await Warehouse.create({ company, name:'المخزن الرئيسي', code:'MAIN', isDefault:true, createdBy:userId });
    else { warehouse.isDefault = true; await warehouse.save(); }
  }
  // ترحيل الرصيد القديم تلقائياً إلى المخزن الرئيسي دون تغيير إجمالي المخزون.
  const products = await Product.find({ company, $or:[{warehouseBalances:{$exists:false}},{warehouseBalances:{$size:0}}] });
  for (const p of products) { p.warehouseBalances = [{ warehouse:warehouse._id, quantity:Number(p.currentBalance||0) }]; await p.save(); }
  return warehouse;
}
router.get('/', guard('warehouses.view'), async (req,res) => {
  try { if (!companyId(req)) return res.status(403).json({message:'لا توجد شركة مرتبطة'}); await getDefault(companyId(req),req.user._id); const rows=await Warehouse.find({company:companyId(req)}).sort({isDefault:-1,name:1}); res.json(rows); }
  catch(e){res.status(500).json({message:e.message});}
});
router.post('/', guard('warehouses.manage'), transactional(async(req,res)=>{
  try { const name=String(req.body.name||'').trim(); if(!name) return res.status(400).json({message:'اسم المخزن مطلوب'}); const company=companyId(req); if(!company)return res.status(403).json({message:'لا توجد شركة'}); const count=await Warehouse.countDocuments({company}); if(req.body.isDefault) await Warehouse.updateMany({company},{isDefault:false}); const w=await Warehouse.create({company,name,code:req.body.code||'',address:req.body.address||'',notes:req.body.notes||'',isDefault:!!req.body.isDefault||count===0,createdBy:req.user._id}); res.status(201).json(w); }
  catch(e){res.status(e.code===11000?409:500).json({message:e.code===11000?'اسم المخزن مستخدم بالفعل':e.message});}
}));
router.put('/:id', guard('warehouses.manage'), transactional(async(req,res)=>{
  try { const w=await Warehouse.findOne({_id:req.params.id,company:companyId(req)}); if(!w)return res.status(404).json({message:'المخزن غير موجود'}); if(req.body.name!==undefined)w.name=String(req.body.name).trim(); for(const k of ['code','address','notes','isActive'])if(req.body[k]!==undefined)w[k]=req.body[k]; if(req.body.isDefault){await Warehouse.updateMany({company:companyId(req)},{isDefault:false});w.isDefault=true;w.isActive=true;} await w.save(); res.json(w); }
  catch(e){res.status(e.code===11000?409:500).json({message:e.message});}
}));
router.delete('/:id', guard('warehouses.manage'), transactional(async(req,res)=>{
  try { const w=await Warehouse.findOne({_id:req.params.id,company:companyId(req)}); if(!w)return res.status(404).json({message:'المخزن غير موجود'}); if(w.isDefault)return res.status(400).json({message:'لا يمكن حذف المخزن الافتراضي؛ عيّن مخزناً آخر أولاً'}); const used=await Product.countDocuments({company:companyId(req),'warehouseBalances.warehouse':w._id,'warehouseBalances.quantity':{$gt:0}}); if(used)return res.status(400).json({message:'لا يمكن حذف مخزن به أرصدة. انقل الأرصدة أولاً'}); w.isActive=false; await w.save(); res.json({message:'تم إيقاف المخزن بدلاً من حذفه للحفاظ على سجل الحركات'}); }
  catch(e){res.status(500).json({message:e.message});}
}));
router.get('/products', guard('warehouses.transfer'), async(req,res)=>{ try { const rows=await Product.find({company:companyId(req)}).select('name serialNumber packagingType currentBalance').sort({name:1});res.json(rows); } catch(e){res.status(500).json({message:e.message});} });
router.get('/balances', guard('warehouses.statement'), async(req,res)=>{
  try { const company=companyId(req); const warehouseId=req.query.warehouseId; const filter={company}; if(warehouseId){if(!mongoose.isValidObjectId(warehouseId))return res.status(400).json({message:'المخزن غير صالح'});filter['warehouseBalances.warehouse']=warehouseId;} const products=await Product.find(filter).sort({name:1}).lean(); const rows=products.map(p=>{const balances=(p.warehouseBalances||[]).filter(b=>!warehouseId||String(b.warehouse)===String(warehouseId));return {...p,warehouseQuantity:balances.reduce((n,b)=>n+Number(b.quantity||0),0)};}).filter(p=>!warehouseId||p.warehouseQuantity!==0); res.json(rows); }
  catch(e){res.status(500).json({message:e.message});}
});
router.post('/transfer', guard('warehouses.transfer'), transactional(async(req,res)=>{
  try { const {productId,fromWarehouseId,toWarehouseId,note}=req.body; const qty=Number(req.body.quantity); if(!productId||!fromWarehouseId||!toWarehouseId||fromWarehouseId===toWarehouseId||!Number.isFinite(qty)||qty<=0)return res.status(400).json({message:'حدد الصنف والمخزنين وكمية صحيحة أكبر من صفر'}); const company=companyId(req); const [product,from,to]=await Promise.all([Product.findOne({_id:productId,company}),Warehouse.findOne({_id:fromWarehouseId,company,isActive:true}),Warehouse.findOne({_id:toWarehouseId,company,isActive:true})]); if(!product||!from||!to)return res.status(404).json({message:'الصنف أو أحد المخزنين غير موجود أو غير نشط'}); product.warehouseBalances=product.warehouseBalances||[]; const get=b=>product.warehouseBalances.find(x=>String(x.warehouse)===String(b)); let fb=get(from._id);if(!fb){product.warehouseBalances.push({warehouse:from._id,quantity:product.warehouseBalances.length===0&&from.isDefault?Number(product.currentBalance||0):0});fb=product.warehouseBalances.find(x=>String(x.warehouse)===String(from._id));} let tb=get(to._id);if(!tb){product.warehouseBalances.push({warehouse:to._id,quantity:0});tb=product.warehouseBalances.find(x=>String(x.warehouse)===String(to._id));} if(Number(fb.quantity||0)+1e-9<qty)return res.status(400).json({message:`الرصيد غير كافٍ في ${from.name}. المتاح ${fb.quantity||0}`}); fb.quantity=Number((Number(fb.quantity)-qty).toFixed(6));tb.quantity=Number((Number(tb.quantity)+qty).toFixed(6)); await product.save(); const common={company,product:product._id,productName:product.name,productSerial:product.serialNumber,reference:'TRANSFER',note:String(note||'تحويل بين مخازن'),createdBy:req.user._id}; await StockMovement.create({...common,type:'transfer_out',warehouse:from._id,fromWarehouse:from._id,toWarehouse:to._id,quantity:-qty,balanceAfter:fb.quantity}); await StockMovement.create({...common,type:'transfer_in',warehouse:to._id,fromWarehouse:from._id,toWarehouse:to._id,quantity:qty,balanceAfter:tb.quantity}); res.status(201).json({message:'تم التحويل بنجاح',product,fromWarehouse:from.name,toWarehouse:to.name,quantity:qty}); }
  catch(e){res.status(500).json({message:e.message});}
}));
router.get('/movements', guard('warehouses.statement'), async(req,res)=>{
  try { const filter={company:companyId(req)}; for(const k of ['warehouseId','productId','type'])if(req.query[k])filter[k==='warehouseId'?'warehouse':k==='productId'?'product':'type']=req.query[k]; const df={}; if(req.query.from){const d=new Date(req.query.from);d.setHours(0,0,0,0);df.$gte=d;}if(req.query.to){const d=new Date(req.query.to);d.setHours(23,59,59,999);df.$lte=d;}if(Object.keys(df).length)filter.createdAt=df; const rows=await StockMovement.find(filter).populate('warehouse fromWarehouse toWarehouse','name').populate('createdBy','name username').sort({createdAt:-1}).limit(1000);res.json(rows); }
  catch(e){res.status(500).json({message:e.message});}
});
module.exports=router;
