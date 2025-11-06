# Hướng dẫn lưu ảnh vào RDS (MySQL BLOB)

Ứng dụng hiện tại đã được cấu hình để lưu ảnh trực tiếp vào RDS MySQL database dưới dạng BLOB thay vì lưu trên EC2.

## 📋 Các bước setup

### 1. Cập nhật Database Schema

Chạy script migration để thêm các cột cần thiết:

```sql
-- Thêm cột image_blob (LONGBLOB) để lưu ảnh
ALTER TABLE posts 
ADD COLUMN image_blob LONGBLOB NULL AFTER image_path;

-- Thêm cột image_mimetype để lưu loại file (image/jpeg, image/png)
ALTER TABLE posts 
ADD COLUMN image_mimetype VARCHAR(100) NULL AFTER image_blob;
```

Hoặc chạy file migration:
```bash
mysql -h your-rds-endpoint -u admin -p travelapp < migration_add_image_blob.sql
```

### 2. Kiểm tra Schema

Kiểm tra xem các cột đã được thêm chưa:
```sql
DESCRIBE posts;
```

Kết quả mong đợi:
```
+---------------+--------------+------+-----+---------+----------------+
| Field         | Type         | Null | Key | Default | Extra          |
+---------------+--------------+------+-----+---------+----------------+
| id            | int          | NO   | PRI | NULL    | auto_increment |
| title         | varchar(255) | YES  |     | NULL    |                |
| content       | text         | YES  |     | NULL    |                |
| image_path    | varchar(255) | YES  |     | NULL    |                |
| image_blob    | longblob     | YES  |     | NULL    |                |
| image_mimetype| varchar(100) | YES  |     | NULL    |                |
| created_at    | timestamp    | YES  |     | NULL    |                |
+---------------+--------------+------+-----+---------+----------------+
```

### 3. Restart Server

Không cần thay đổi `.env`, chỉ cần restart server:
```bash
npm start
```

## 🎯 Cách hoạt động

### Upload ảnh
- Khi user upload ảnh, file được đọc vào memory (multer memoryStorage)
- Ảnh được lưu trực tiếp vào database dưới dạng BLOB
- MIME type được lưu để serve đúng content-type

### Hiển thị ảnh
- Ảnh được serve qua route `/image/:id`
- Route này đọc BLOB từ database và trả về với đúng content-type
- Views sử dụng `/image/{postId}` thay vì `/uploads/filename`

### Ví dụ:
```html
<!-- Thay vì -->
<img src="/uploads/1234567890-photo.jpg">

<!-- Bây giờ dùng -->
<img src="/image/1">  <!-- 1 là post ID -->
```

## 📊 So sánh

### Trước (Local Storage)
- ✅ Đơn giản
- ❌ Tốn dung lượng EC2
- ❌ Mất dữ liệu khi xóa EC2
- ❌ Không scalable

### Sau (RDS BLOB)
- ✅ Backup tự động cùng database
- ✅ Không tốn dung lượng EC2
- ✅ Dễ migrate/di chuyển
- ✅ Tất cả dữ liệu ở một nơi
- ⚠️ Database lớn hơn (cần plan storage)
- ⚠️ Performance hơi chậm hơn khi serve ảnh

## 🔧 Troubleshooting

### Lỗi: Column 'image_blob' doesn't exist
**Giải pháp:** Chạy migration script để thêm cột

### Lỗi: Request entity too large
**Giải pháp:** Tăng `max_allowed_packet` trong MySQL:
```sql
SET GLOBAL max_allowed_packet=16777216;  -- 16MB
```

Hoặc trong `my.cnf`:
```ini
[mysqld]
max_allowed_packet=16M
```

### Ảnh không hiển thị
**Kiểm tra:**
1. Route `/image/:id` có hoạt động không
2. Database có dữ liệu trong `image_blob` không
3. Content-Type có đúng không

Test:
```bash
curl http://localhost:3000/image/1
```

### Database quá lớn
**Giải pháp:** 
- Nén ảnh trước khi upload (client-side)
- Giới hạn kích thước ảnh (đã có: 5MB)
- Xem xét dùng S3 cho production

## 📝 Migration từ Local sang RDS

Nếu bạn đã có ảnh lưu trên EC2 và muốn migrate sang RDS:

```javascript
// Script migration (chạy một lần)
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

async function migrateImages() {
  const pool = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    database: process.env.DB_NAME
  });

  // Get all posts with image_path
  const [posts] = await pool.query(
    'SELECT id, image_path FROM posts WHERE image_path IS NOT NULL'
  );

  for (const post of posts) {
    const filePath = path.join(__dirname, post.image_path.replace(/^\//, ''));
    
    if (fs.existsSync(filePath)) {
      const imageBuffer = fs.readFileSync(filePath);
      const mimetype = post.image_path.endsWith('.png') ? 'image/png' : 'image/jpeg';
      
      await pool.query(
        'UPDATE posts SET image_blob = ?, image_mimetype = ? WHERE id = ?',
        [imageBuffer, mimetype, post.id]
      );
      
      console.log(`Migrated image for post ${post.id}`);
    }
  }
  
  await pool.end();
}

migrateImages();
```

## 🚀 Production Notes

**Lưu ý quan trọng:**
- LONGBLOB có thể lưu đến 4GB nhưng không nên lưu ảnh quá lớn
- Nên nén ảnh trước khi upload
- Database backup sẽ bao gồm cả ảnh (backup lớn hơn)
- Với traffic lớn, nên cân nhắc dùng S3 + CloudFront CDN

**Best Practices:**
- Giới hạn kích thước ảnh: 1-2MB
- Resize ảnh trước khi upload
- Sử dụng thumbnail cho list view
- Cache ảnh ở application level

