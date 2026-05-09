const functions = require("firebase-functions");
const admin = require("firebase-admin");
const cloudinary = require("cloudinary").v2;

admin.initializeApp();

// Configure Cloudinary using environment variables
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

exports.deleteExpiredImages = functions.pubsub.schedule("every 24 hours").onRun(async (context) => {
  const db = admin.firestore();
  const now = Date.now();
  
  const snapshot = await db.collection("user_images")
    .where("expiryAt", "<=", now)
    .get();

  if (snapshot.empty) {
    console.log("No expired images found.");
    return null;
  }

  const batch = db.batch();
  let deletedCount = 0;

  for (const doc of snapshot.docs) {
    const data = doc.data();
    const screenshotUrl = data.screenshotUrl;
    
    // Extract public_id from secure_url
    // Example url: https://res.cloudinary.com/demo/image/upload/v1234567890/folder/sample.jpg
    if (screenshotUrl && screenshotUrl.includes("cloudinary.com")) {
      try {
        const parts = screenshotUrl.split("/");
        const lastPart = parts[parts.length - 1]; // "sample.jpg"
        const publicIdWithExt = lastPart;
        const publicId = publicIdWithExt.split(".")[0];
        // Also figure out folder if any. This assume flat or we need to extract from /upload/ prefix
        // A robust way:
        const uploadIndex = parts.indexOf("upload");
        let fullPublicId = publicId;
        if (uploadIndex !== -1 && uploadIndex < parts.length - 2) {
           // Skip version folder if it exists (starts with 'v' and followed by numbers)
           let startIndex = uploadIndex + 1;
           if (parts[startIndex].match(/^v\d+$/)) {
             startIndex++;
           }
           const relevantParts = parts.slice(startIndex);
           relevantParts[relevantParts.length - 1] = relevantParts[relevantParts.length - 1].split('.')[0];
           fullPublicId = relevantParts.join('/');
        }
        
        await cloudinary.uploader.destroy(fullPublicId);
        console.log(`Deleted from Cloudinary: ${fullPublicId}`);
      } catch (err) {
        console.error(`Failed to delete Cloudinary image: ${screenshotUrl}`, err);
      }
    }
    
    batch.delete(doc.ref);
    deletedCount++;
  }

  await batch.commit();
  console.log(`Successfully deleted ${deletedCount} expired images.`);
  return null;
});
