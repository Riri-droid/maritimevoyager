/**
 * shippingRoutes.js — Waypoint-based ocean shipping routes.
 *
 * Each route defines a series of [lat, lon] waypoints that follow
 * actual ocean corridors, avoiding land masses. These waypoints are
 * interpolated into smooth curves on the 3D globe.
 *
 * Format:  [latitude, longitude]
 */

export const shippingRoutes = [
  {
    id: 'dubai-singapore',
    name: 'Dubai → Singapore',
    color: '#00C2FF',
    waypoints: [
      [25.276,  55.296],   // Dubai (Port Rashid)
      [24.0,    56.5],     // Gulf of Oman
      [22.5,    59.0],     // Arabian Sea – off Oman coast
      [18.0,    65.0],     // Arabian Sea – open water
      [14.0,    72.0],     // off western India (Goa)
      [10.0,    76.0],     // south-west India (Kerala coast)
      [7.0,     80.0],     // south of Sri Lanka
      [5.5,     85.0],     // Bay of Bengal – open water
      [4.0,     90.0],     // Andaman Sea approach
      [3.0,     95.0],     // north Sumatra passage
      [2.0,    100.0],     // Malacca Strait
      [1.264,  103.822],   // Singapore
    ],
  },
  {
    id: 'rotterdam-singapore',
    name: 'Rotterdam → Singapore',
    color: '#22c55e',
    waypoints: [
      [51.923,    4.479],  // Rotterdam
      [50.0,      1.0],    // English Channel
      [48.5,     -5.5],    // off Brittany (Atlantic)
      [43.0,     -9.5],    // Bay of Biscay
      [37.0,     -9.0],    // off Portugal
      [36.0,     -5.6],    // Strait of Gibraltar
      [37.0,      5.0],    // Western Mediterranean
      [35.0,     15.0],    // Central Mediterranean
      [33.5,     28.0],    // off Crete
      [31.5,     32.0],    // Suez Canal approach
      [30.0,     32.5],    // Suez Canal
      [27.5,     34.0],    // Red Sea north
      [22.0,     38.0],    // Red Sea central
      [13.0,     43.0],    // Bab el-Mandeb Strait
      [12.5,     50.0],    // Gulf of Aden
      [14.0,     55.0],    // Arabian Sea west
      [12.0,     65.0],    // Arabian Sea open
      [10.0,     76.0],    // south-west India
      [7.0,      80.0],    // south of Sri Lanka
      [5.0,      85.0],    // Bay of Bengal
      [3.5,      92.0],    // Andaman Sea
      [2.0,     100.0],    // Malacca Strait
      [1.264,   103.822],  // Singapore
    ],
  },
  {
    id: 'shanghai-losangeles',
    name: 'Shanghai → Los Angeles',
    color: '#a855f7',
    waypoints: [
      [31.230,  121.474],  // Shanghai
      [31.0,    124.0],    // East China Sea
      [33.0,    130.0],    // south of Japan
      [34.5,    140.0],    // Pacific – off Japan
      [36.0,    150.0],    // open Pacific
      [38.0,    160.0],    // North Pacific
      [39.5,    170.0],    // mid-Pacific
      [40.0,    180.0],    // International Date Line
      [40.0,   -170.0],    // mid-Pacific west
      [39.0,   -160.0],    // mid-Pacific
      [37.5,   -150.0],    // North Pacific
      [36.0,   -140.0],    // approaching North America
      [35.0,   -130.0],    // off California
      [34.0,   -122.0],    // Channel Islands approach
      [33.741, -118.265],  // Los Angeles
    ],
  },
  {
    id: 'tokyo-dubai',
    name: 'Tokyo → Dubai',
    color: '#eab308',
    waypoints: [
      [35.653,  139.839],  // Tokyo Bay
      [33.0,    135.0],    // south of Japan
      [30.0,    130.0],    // East China Sea
      [25.0,    122.0],    // off Taiwan
      [20.0,    117.0],    // South China Sea north
      [14.0,    113.0],    // South China Sea central
      [8.0,     108.0],    // off Vietnam
      [4.0,     105.0],    // South China Sea south
      [1.5,     104.0],    // Singapore Strait
      [2.0,     100.0],    // Malacca Strait east
      [4.5,      96.0],    // Malacca Strait west
      [7.0,      80.0],    // south of Sri Lanka
      [10.0,     72.0],    // Arabian Sea east
      [14.0,     62.0],    // Arabian Sea open
      [20.0,     58.0],    // off Oman
      [24.0,     56.5],    // Gulf of Oman
      [25.276,   55.296],  // Dubai
    ],
  },
  {
    id: 'mumbai-singapore',
    name: 'Mumbai → Singapore',
    color: '#f43f5e',
    waypoints: [
      [19.076,   72.878],  // Mumbai
      [14.5,     75.0],    // Arabian Sea – off Karnataka
      [10.0,     80.0],    // south of India (Palk Strait area)
      [7.0,      85.0],    // Bay of Bengal south
      [4.0,      95.0],    // Andaman Sea
      [2.5,     100.0],    // Malacca Strait
      [1.352,   103.820],  // Singapore
    ],
  },
]
