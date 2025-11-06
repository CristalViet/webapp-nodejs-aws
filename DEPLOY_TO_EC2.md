# Hướng dẫn Deploy Code lên EC2

Có nhiều cách để chuyển code từ local lên EC2. Chọn phương pháp phù hợp với bạn:

## 📋 Mục lục
1. [SCP/SFTP (Windows với PowerShell/OpenSSH)](#1-scpsftp-recommended)
2. [Git Clone](#2-git-clone-recommended)
3. [VS Code Remote SSH](#3-vs-code-remote-ssh)
4. [AWS Systems Manager](#4-aws-systems-manager-session-manager)
5. [FileZilla/WinSCP (GUI)](#5-filezilla-winscp-gui)

---

## 1. SCP/SFTP (Recommended)

### Windows PowerShell/OpenSSH

**Bước 1:** Mở PowerShell và cd đến project folder
```powershell
cd D:\Project\AWS\Web_GuestBook\travel-guestbook
```

**Bước 2:** Copy toàn bộ project lên EC2
```powershell
# Syntax: scp -r -i key.pem local_folder ec2-user@ec2-ip:remote_path

# Ví dụ với key file:
scp -r -i "C:\path\to\your-key.pem" * ec2-user@your-ec2-ip-address:/home/ec2-user/travel-guestbook

# Hoặc nếu dùng username ubuntu:
scp -r -i "C:\path\to\your-key.pem" * ubuntu@your-ec2-ip-address:/home/ubuntu/travel-guestbook
```

**Bước 3:** SSH vào EC2 và cài đặt
```powershell
ssh -i "C:\path\to\your-key.pem" ec2-user@your-ec2-ip-address
```

Trên EC2:
```bash
cd travel-guestbook
npm install
# Tạo file .env
nano .env
# Chạy migration nếu cần
mysql -h your-rds-endpoint -u admin -p travelapp < migration_add_image_blob.sql
npm start
```

### Exclude node_modules và uploads (Tối ưu)

Tạo file `.scpignore` hoặc chỉ copy các file cần thiết:

```powershell
# Copy chỉ các file cần thiết (loại bỏ node_modules, uploads)
scp -r -i "key.pem" `
  app.js `
  package.json `
  package-lock.json `
  views `
  public `
  migration_add_image_blob.sql `
  RDS_STORAGE_SETUP.md `
  .env.example `
  ec2-user@ec2-ip:/home/ec2-user/travel-guestbook
```

---

## 2. Git Clone (Recommended)

Nếu code đã được push lên Git (GitHub, GitLab, Bitbucket):

**Bước 1:** SSH vào EC2
```bash
ssh -i "key.pem" ec2-user@ec2-ip
```

**Bước 2:** Clone repository
```bash
# Cài đặt Git nếu chưa có
sudo yum install git -y  # Amazon Linux
# hoặc
sudo apt-get update && sudo apt-get install git -y  # Ubuntu

# Clone repository
cd ~
git clone https://github.com/your-username/travel-guestbook.git
# hoặc nếu dùng SSH key
git clone git@github.com:your-username/travel-guestbook.git

cd travel-guestbook
```

**Bước 3:** Cài đặt dependencies
```bash
# Cài đặt Node.js nếu chưa có
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.0/install.sh | bash
source ~/.bashrc
nvm install 18
nvm use 18

# Cài đặt dependencies
npm install
```

**Bước 4:** Tạo file .env
```bash
nano .env
```

Nhập nội dung:
```env
DB_HOST=your-rds-endpoint.region.rds.amazonaws.com
DB_PORT=3306
DB_USER=admin
DB_PASS=your_password
DB_NAME=travelapp
PORT=3000
```

**Bước 5:** Chạy migration
```bash
mysql -h your-rds-endpoint -u admin -p travelapp < migration_add_image_blob.sql
```

**Bước 6:** Chạy ứng dụng
```bash
npm start
```

**Bước 7:** (Optional) Dùng PM2 để chạy background
```bash
npm install -g pm2
pm2 start app.js --name travel-guestbook
pm2 save
pm2 startup  # Tạo systemd service
```

---

## 3. VS Code Remote SSH

**Bước 1:** Cài extension "Remote - SSH" trong VS Code

**Bước 2:** Cấu hình SSH config
- Mở Command Palette (Ctrl+Shift+P)
- Chọn "Remote-SSH: Open SSH Configuration File"
- Thêm config:

```
Host ec2-travel
    HostName your-ec2-ip-address
    User ec2-user
    IdentityFile C:\path\to\your-key.pem
```

**Bước 3:** Kết nối
- Command Palette → "Remote-SSH: Connect to Host" → chọn "ec2-travel"
- Mở folder trên EC2 hoặc drag & drop files

**Bước 4:** Terminal trong VS Code sẽ là terminal của EC2

---

## 4. AWS Systems Manager Session Manager

Nếu EC2 đã được cấu hình IAM role và Systems Manager:

**Bước 1:** Cài AWS CLI và Session Manager plugin
```powershell
# Download Session Manager plugin
# https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-working-with-install-plugin.html
```

**Bước 2:** Kết nối không cần SSH key
```powershell
aws ssm start-session --target i-your-instance-id
```

**Bước 3:** Copy files qua S3
```powershell
# Upload lên S3
aws s3 cp . s3://your-bucket/travel-guestbook/ --recursive --exclude "node_modules/*" --exclude "uploads/*"

# Trên EC2, download từ S3
aws s3 cp s3://your-bucket/travel-guestbook/ . --recursive
```

---

## 5. FileZilla/WinSCP (GUI)

### FileZilla

**Bước 1:** Download FileZilla: https://filezilla-project.org/

**Bước 2:** Cấu hình SFTP connection
- File → Site Manager → New Site
- Protocol: SFTP
- Host: your-ec2-ip-address
- Port: 22
- Logon Type: Key file
- User: ec2-user (hoặc ubuntu)
- Key file: Chọn file .pem của bạn

**Bước 3:** Convert .pem sang .ppk (nếu cần)
- Download PuTTYgen: https://www.putty.org/
- Load .pem file → Save private key as .ppk

**Bước 4:** Kéo thả files từ local lên EC2

### WinSCP

**Bước 1:** Download WinSCP: https://winscp.net/

**Bước 2:** Tạo session mới
- Protocol: SFTP
- Host name: your-ec2-ip-address
- User name: ec2-user
- Private key file: Chọn .pem file

**Bước 3:** Kéo thả files

---

## ✅ Checklist sau khi deploy

Sau khi upload code lên EC2:

- [ ] Cài đặt Node.js (nếu chưa có)
- [ ] `npm install` để cài dependencies
- [ ] Tạo file `.env` với đúng credentials
- [ ] Chạy migration: `mysql < migration_add_image_blob.sql`
- [ ] Kiểm tra firewall/security group cho phép port 3000 (hoặc port bạn dùng)
- [ ] Test kết nối database
- [ ] Chạy `npm start` hoặc dùng PM2
- [ ] Test truy cập từ browser

---

## 🔧 Setup PM2 (Production)

Để chạy ứng dụng tự động restart khi server reboot:

```bash
# Cài đặt PM2
npm install -g pm2

# Chạy ứng dụng
pm2 start app.js --name travel-guestbook

# Lưu cấu hình
pm2 save

# Tạo startup script
pm2 startup
# Chạy lệnh được PM2 output ra

# Kiểm tra status
pm2 status
pm2 logs travel-guestbook
```

---

## 🌐 Expose Application

### Security Group
- Mở port 3000 (hoặc port bạn dùng) trong EC2 Security Group
- Source: 0.0.0.0/0 (hoặc chỉ IP của bạn)

### Access từ browser
```
http://your-ec2-ip-address:3000
```

### Hoặc dùng Application Load Balancer (ALB)
- Tạo ALB trước EC2
- Point domain về ALB
- ALB forward traffic đến EC2:3000

---

## 🐛 Troubleshooting

### Lỗi: Permission denied (publickey)
**Giải pháp:**
```bash
# Kiểm tra quyền file .pem
chmod 400 key.pem  # Linux/Mac
# Windows: Properties → Security → Advanced → Disable inheritance
```

### Lỗi: Connection timeout
**Giải pháp:**
- Kiểm tra Security Group cho phép SSH (port 22)
- Kiểm tra EC2 instance đang running
- Kiểm tra Public IP/Elastic IP

### Lỗi: npm command not found
**Giải pháp:**
```bash
# Cài đặt Node.js qua nvm
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.0/install.sh | bash
source ~/.bashrc
nvm install 18
nvm use 18
```

### Lỗi: Cannot connect to MySQL
**Giải pháp:**
- Kiểm tra RDS Security Group cho phép EC2 Security Group
- Kiểm tra .env file có đúng credentials không
- Test connection: `mysql -h host -u user -p`

---

## 📝 Quick Deploy Script

Tạo file `deploy.sh` để tự động hóa:

```bash
#!/bin/bash
# deploy.sh

echo "🚀 Deploying to EC2..."

# Variables
EC2_HOST="your-ec2-ip"
EC2_USER="ec2-user"
KEY_PATH="C:/path/to/key.pem"
LOCAL_PATH="."
REMOTE_PATH="/home/ec2-user/travel-guestbook"

# Copy files (exclude node_modules, uploads, .env)
scp -r -i "$KEY_PATH" \
  --exclude 'node_modules' \
  --exclude 'uploads' \
  --exclude '.env' \
  "$LOCAL_PATH"/* \
  "$EC2_USER@$EC2_HOST:$REMOTE_PATH"

echo "✅ Files uploaded!"
echo "📝 Next steps:"
echo "  1. SSH into EC2: ssh -i $KEY_PATH $EC2_USER@$EC2_HOST"
echo "  2. cd $REMOTE_PATH"
echo "  3. npm install"
echo "  4. Create .env file"
echo "  5. Run migration"
echo "  6. npm start"
```

Chạy:
```powershell
bash deploy.sh
```

---

**Chọn phương pháp phù hợp nhất với bạn!** 
- **Nhanh nhất:** Git Clone (nếu có Git repo)
- **Dễ nhất:** FileZilla/WinSCP (GUI)
- **Tốt nhất:** VS Code Remote SSH (code trực tiếp trên EC2)

