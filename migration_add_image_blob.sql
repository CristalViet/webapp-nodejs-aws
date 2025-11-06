-- Migration script to add image_blob column to posts table
-- Run this SQL script on your RDS MySQL database

-- Add image_blob column (LONGBLOB can store up to 4GB)
ALTER TABLE posts 
ADD COLUMN image_blob LONGBLOB NULL AFTER image_path;

-- Add image_mimetype column to store MIME type (e.g., image/jpeg, image/png)
ALTER TABLE posts 
ADD COLUMN image_mimetype VARCHAR(100) NULL AFTER image_blob;

-- Optional: Keep image_path for backward compatibility or remove it
-- If you want to remove image_path column after migration:
-- ALTER TABLE posts DROP COLUMN image_path;

-- Verify the changes
SELECT 
    COLUMN_NAME, 
    DATA_TYPE, 
    CHARACTER_MAXIMUM_LENGTH 
FROM 
    INFORMATION_SCHEMA.COLUMNS 
WHERE 
    TABLE_SCHEMA = DATABASE() 
    AND TABLE_NAME = 'posts'
    AND COLUMN_NAME IN ('image_blob', 'image_mimetype', 'image_path');

