# Deploy script for Windows PowerShell
# Chạy: .\deploy.ps1

# ========== CẤU HÌNH ==========
$EC2_IP = "your-ec2-ip-address"  # Thay bằng IP EC2 của bạn
$EC2_USER = "ec2-user"             # hoặc "ubuntu" tùy AMI
$KEY_PATH = "C:\path\to\your-key.pem"  # Đường dẫn đến file .pem
$REMOTE_PATH = "/home/ec2-user/travel-guestbook"  # Path trên EC2

# ========== SCRIPT ==========
Write-Host "🚀 Starting deployment to EC2..." -ForegroundColor Green

# Kiểm tra file key tồn tại
if (-not (Test-Path $KEY_PATH)) {
    Write-Host "❌ Key file not found: $KEY_PATH" -ForegroundColor Red
    exit 1
}

Write-Host "📦 Copying files to EC2..." -ForegroundColor Yellow

# Copy files (loại bỏ node_modules, uploads, .env)
$filesToCopy = @(
    "app.js",
    "package.json",
    "package-lock.json",
    "views",
    "public",
    "migration_add_image_blob.sql",
    "RDS_STORAGE_SETUP.md",
    "DEPLOY_TO_EC2.md",
    ".env.example"
)

foreach ($file in $filesToCopy) {
    if (Test-Path $file) {
        Write-Host "  → Copying $file..." -ForegroundColor Cyan
        scp -r -i $KEY_PATH "$file" "${EC2_USER}@${EC2_IP}:${REMOTE_PATH}/"
    }
}

Write-Host "✅ Files uploaded successfully!" -ForegroundColor Green
Write-Host ""
Write-Host "📝 Next steps on EC2:" -ForegroundColor Yellow
Write-Host "  1. SSH into EC2:" -ForegroundColor White
Write-Host "     ssh -i `"$KEY_PATH`" $EC2_USER@$EC2_IP" -ForegroundColor Cyan
Write-Host ""
Write-Host "  2. On EC2, run these commands:" -ForegroundColor White
Write-Host "     cd $REMOTE_PATH" -ForegroundColor Cyan
Write-Host "     npm install" -ForegroundColor Cyan
Write-Host "     nano .env  # Create .env file with DB credentials" -ForegroundColor Cyan
Write-Host "     mysql -h your-rds-endpoint -u admin -p travelapp < migration_add_image_blob.sql" -ForegroundColor Cyan
Write-Host "     npm start" -ForegroundColor Cyan
Write-Host ""

