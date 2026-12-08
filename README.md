# نظام إدارة المخازن متعدد الشركات

نظام ويب عربي RTL مبني على React + Node.js/Express + MongoDB/Mongoose ويعمل عبر Docker Compose.

## ما تم تحسينه في هذه النسخة

- عزل النسخ الاحتياطي والاستعادة والحذف على الشركة المسجل بها المستخدم؛ لم تعد عمليات Restore/Wipe تنفذ حذفاً عاماً على كل الشركات.
- تنفيذ فواتير الشراء والبيع والمرتجعات والدفعات وحركات المخزون داخل MongoDB Transactions، وكذلك حركات كشف الحساب اليدوية وجلسات نقطة البيع وتعديلات المنتجات والمستخدمين المغطاة بالوسيط.
- إضافة MongoDB Replica Set من عقدة واحدة في Docker Compose حتى تدعم قاعدة البيانات المعاملات.
- إصلاح تسجيل حركات مرتجعات الشراء والبيع بتمرير معرف الشركة صراحةً.
- عدم تجاهل فشل تسجيل حركة المخزون؛ أي فشل في العملية المالية/المخزنية يلغي المعاملة.
- إصلاح كشف الحساب: يسجل إجمالي الفاتورة مديناً والمدفوع دائناً، بينما الرصيد الحالي يزيد/ينقص بالمتبقي فقط.
- تمييز فواتير المرتجعات حتى لا تدخل ضمن إجماليات المبيعات والمشتريات والأرباح العادية.
- منع تعديل الرصيد الحالي أو الافتتاحي للصنف مباشرة من شاشة التعديل؛ تمت إضافة API لتسوية المخزون تسجل الرصيد والحركة في معاملة واحدة وتتطلب صلاحية `inventory.adjust`.
- أرقام فواتير وأصناف وعملاء وموردين متسلسلة باستخدام عداد ذري لكل شركة/سنة بدلاً من `countDocuments + 1`.
- حفظ اسم وشعار الشركة على سجل الشركة نفسه بدلاً من تغيير متغيرات بيئة عامة مشتركة بين كل المستأجرين.
- إغلاق إنشاء أول Super Admin من واجهة الإنترنت في الإنتاج، واستخدام أمر إعداد محلي من داخل حاوية الخادم.
- كلمات مرور جديدة بحد أدنى 12 حرفاً، تقييد محاولات الدخول، ترويسات أمان، وتقييد CORS.
- إزالة ملفات `.env` ومفاتيح وشهادات TLS/ACME الخاصة من حزمة السورس.
- إعداد Nginx لتمرير `/api` و`/uploads` إلى الخادم الخلفي.

## متطلبات النشر

- Docker Engine وDocker Compose Plugin حديثان.
- دومين وHTTPS عبر Reverse Proxy موثوق (Nginx/Traefik/Cloudflare Tunnel).
- مساحة تخزين ونسخ احتياطية خارجية مشفرة.
- لا تفتح منفذ MongoDB للإنترنت.

## إعداد أول نشر

من مجلد المشروع على السيرفر:

```bash
cp backend/.env.example backend/.env
openssl rand -hex 48
```

افتح `backend/.env` وضع القيمة الناتجة في `JWT_SECRET`، واستبدل `CORS_ORIGIN` بدومين النظام الفعلي مثل `https://inventory.example.com`.

قبل استبدال حاويات إصدار قديم، احفظ ملفات الصور الموجودة داخل الحاوية القديمة:

```bash
docker cp inventorydb_backend:/app/uploads ./uploads-migration
```

احتفظ باسم مشروع Compose كما كان في النشر السابق حتى يعيد استخدام Volume قاعدة البيانات نفسه. تحقق من اسم Volume الحالي قبل التشغيل:

```bash
docker inspect inventorydb_mongo --format '{{range .Mounts}}{{.Name}} -> {{.Destination}}{{end}}'
docker volume ls
```

لا تشغّل `docker compose down -v`. بعد إنشاء Volume الصور الجديد، انسخ الملفات المحفوظة إليه إذا كان النشر القديم لا يستخدم Volume للصور.

ثم شغّل:

```bash
docker compose build --no-cache
docker compose up -d

docker compose ps
docker compose logs -f --tail=100 mongo backend frontend
```

- الواجهة داخلياً: `http://127.0.0.1:3007`، ويجب إتاحتها للمستخدمين عبر HTTPS Reverse Proxy على الدومين.
- الخادم الخلفي مربوط على `127.0.0.1:5007` فقط، ولا يلزم فتحه للعامة.
- MongoDB داخل شبكة Docker فقط ولا يوجد له Port منشور.

مثال إعداد Nginx على الخادم لاستقبال HTTPS وتمرير الواجهة:

```nginx
server {
    listen 443 ssl http2;
    server_name inventory.example.com;
    client_max_body_size 60m;
    ssl_certificate /etc/letsencrypt/live/inventory.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/inventory.example.com/privkey.pem;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Content-Type-Options nosniff always;
    add_header X-Frame-Options DENY always;
    add_header Referrer-Policy strict-origin-when-cross-origin always;
    location / {
        proxy_pass http://127.0.0.1:3007;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
        proxy_read_timeout 300s;
        proxy_send_timeout 300s;
    }
}
```

أضف تحويل HTTP إلى HTTPS في Server Block منفصل، ولا تضع ملفات الشهادة الخاصة داخل المشروع أو Git. الإعداد الافتراضي `TRUST_PROXY=2` يفترض وجود Nginx خارجي وNginx الواجهة؛ عدّله إذا اختلف عدد البروكسيات الموثوقة في مسارك.

### إنشاء حساب صاحب النظام لأول مرة

إنشاء المشرف العام عبر HTTP مغلق في وضع الإنتاج عمداً حتى لا يسبق مهاجم مالك النظام إلى إنشاء أول حساب. بعد تشغيل الحاويات نفّذ من جلسة SSH موثوقة:

```bash
docker compose exec backend npm run create-superadmin
```

اختر اسم مستخدم وكلمة مرور قوية بطول 12 حرفاً على الأقل. بعدها سجّل الدخول من صفحة النظام وأنشئ الشركات من لوحة المشرف العام.

## فحص البيانات قبل فتح النظام للعملاء

بعد استعادة نسخة بيانات قديمة أو قبل الانتقال للإنتاج شغّل الفحص للقراءة فقط:

```bash
docker compose exec backend npm run audit-data
```

يعرض التقرير فروق أرصدة المخزون مع حركاته، وفروق أرصدة العملاء/الموردين مع دفتر الحركات، وأخطاء إجماليات الفواتير. إذا ظهر `issues` فلا تعتمد الأرصدة قبل التحقيق والتسوية.

**مهم:** التعديلات الجديدة لا تعيد كتابة الحركات القديمة تلقائياً. سجلات الفواتير/الدفعات القديمة التي أنشأتها النسخ السابقة قد تحتوي على فروق محاسبية، ويجب مراجعتها بتقرير التدقيق قبل اعتمادها.

## النسخ الاحتياطي والاستعادة

- استخدم Backup من حساب مدير الشركة؛ النسخة تخص الشركة الحالية فقط.
- احتفظ بنسخة خارج السيرفر، ويفضل مشفرة، واختبر الاستعادة دورياً على بيئة منفصلة.
- Restore يستبدل بيانات الشركة الحالية فقط ويرفض أي مستند في الملف لا يحمل معرف الشركة نفسها.
- Wipe يتطلب كتابة `DELETE_COMPANY_DATA` ولا يحذف بيانات الشركات الأخرى.
- لا تعتبر نسخة JSON بديلاً عن نسخة MongoDB كاملة تشمل إعدادات Replica Set. خذ نسخة `mongodump` دورية أيضاً.

## التشغيل المحلي للتطوير

```bash
cd backend
npm ci
cp .env.example .env
# عدّل MONGO_URI وJWT_SECRET لبيئة التطوير
npm run dev
```

وفي نافذة أخرى:

```bash
cd frontend
npm ci
npm run dev
```

تأكد من تشغيل MongoDB كـ Replica Set إذا كنت تختبر عمليات الكتابة التي تستخدم Transactions. في Docker Compose يتم إعداد ذلك تلقائياً.

## تنبيهات تشغيلية مهمة

- لا تستخدم `docker compose down -v` على خادم يحتوي بيانات؛ هذا يحذف الـ volumes.
- لا تحذف `inventorydb_mongo_data` أو `inventorydb_uploads`.
- لا تضع `.env` أو مفاتيح TLS أو نسخ قواعد البيانات داخل Git أو حزمة السورس.
- استخدم HTTPS، Firewall، تحديثات دورية، مراقبة سجلات، ونسخاً احتياطية خارجية.
- محدد الطلبات داخل التطبيق يعمل لكل عملية Node منفردة؛ عند تشغيل عدة نسخ Backend استخدم Rate Limiting مركزي عند الـ Reverse Proxy/WAF.
- شغّل `npm audit` في مجلدي backend وfrontend بعد توافر الإنترنت، وحدّث أي تبعيات متأثرة قبل فتح النظام للعامة.
- يلزم اختبار التكامل على نسخة من قاعدة بيانات الإنتاج قبل اعتماد أي إصدار. لا يمكن ضمان سلامة البيانات الحقيقية أو إجراء اختبار اختراق من فحص السورس وحده.
