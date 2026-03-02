/**
 * Fix Dr. Rudra P's location data
 * Run once: node scripts/fixRudraLocation.js
 */

const dotenv = require('dotenv');
const connectDB = require('../config/db');
const User = require('../models/User');

dotenv.config();

const fix = async () => {
  try {
    console.log('Connecting to database...');
    await connectDB();

    console.log('Finding Dr. Rudra P...');
    const doctor = await User.findOne({ name: /rudra/i, role: 'doctor' });
    
    if (!doctor) {
      console.log('❌ Dr. Rudra P not found');
      process.exit(1);
    }

    console.log(`Found: ${doctor.name}`);
    console.log(`Current location: ${doctor.location}`);
    console.log(`Current city: ${doctor.city}`);
    console.log(`Current state: ${doctor.state}`);

    // Update to correct values
    doctor.city = 'Vadodara';
    doctor.state = 'Gujarat';
    await doctor.save();

    console.log('\n✅ Updated successfully!');
    console.log(`New city: ${doctor.city}`);
    console.log(`New state: ${doctor.state}`);
    
    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err);
    process.exit(1);
  }
};

fix();
