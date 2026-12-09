"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PROJECT_SLUG_TO_PRODUCT_SKU = exports.PROJECT_KIT_PRODUCTS = void 0;
exports.PROJECT_KIT_PRODUCTS = [
    {
        project_slug: 'smart-irrigation-system',
        project_category: 'IoT & Smart Agriculture',
        name: 'Smart Irrigation System Complete DIY Project Kit',
        slug: 'smart-irrigation-system-diy-kit',
        sku: 'VK-PRJ-001',
        category_slug: 'iot-development-kits',
        subcategory: 'IoT & Smart Agriculture',
        short_description: 'Automatic soil moisture detection and automated plant watering kit with ESP8266 NodeMCU, capacitive soil sensor, 5V relay, mini water pump & code.',
        description: 'Complete turnkey Smart Irrigation System DIY kit for IoT & Smart Agriculture. Monitors volumetric soil moisture via a corrosion-resistant capacitive probe, automatically switching a 5V submersible water pump through an optocoupler relay module when soil drops below the calibrated threshold.',
        regular_price: 2199,
        discounted_price: 1699,
        stock_quantity: 30,
        brand: 'VK Technology',
        gst_rate: 18,
        hsn_code: '85437099',
        specifications: {
            'Project Category': 'IoT & Smart Agriculture',
            'Controller': 'ESP8266 NodeMCU Wi-Fi Module',
            'Soil Sensor': 'Capacitive Soil Moisture Sensor v1.2',
            'Switching': '1-Channel 5V Optocoupler Relay Module',
            'Pump': '5V Mini Submersible Water Pump with 1m Pipe',
            'Difficulty': 'Beginner (2-3 Hours)'
        },
        features: [
            'Corrosion-resistant capacitive soil moisture sensor for long service life',
            'Optocoupler-isolated 5V relay safely switches pump load',
            'Includes tested Arduino/ESP8266 code and wiring circuit diagram'
        ],
        compatibility: 'Arduino IDE, Blynk IoT, NodeMCU',
        package_contents: [
            '1x ESP8266 NodeMCU Wi-Fi Module',
            '1x Capacitive Soil Moisture Sensor v1.2',
            '1x 1-Channel 5V Relay Module',
            '1x 5V Mini Submersible Water Pump with 1m Vinyl Pipe',
            '10x Jumper Wires (Male-to-Female)',
            '1x Circuit Diagram & Source Code Access Card'
        ],
        shipping_weight_grams: 450,
        estimated_dispatch_days: 1,
        is_featured: 1,
        ratings_count: 18,
        average_rating: 4.9,
        images: [
            'https://images.unsplash.com/photo-1558346490-a72e53ae2d4f?auto=format&fit=crop&w=800&q=80'
        ]
    },
    {
        project_slug: 'iot-weather-station',
        project_category: 'IoT & Environmental',
        name: 'IoT Weather Station Complete DIY Project Kit',
        slug: 'iot-weather-station-diy-kit',
        sku: 'VK-PRJ-002',
        category_slug: 'iot-development-kits',
        subcategory: 'IoT & Environmental',
        short_description: 'Cloud-connected environmental telemetry station with ESP32, DHT22 temp/humidity, BMP280 pressure sensor, and 0.96" I2C OLED display.',
        description: 'Build an internet-connected environmental weather monitoring station. Captures ambient temperature, relative humidity (DHT22), and barometric pressure/altitude (BMP280), displaying live values on an OLED screen while streaming data to Blynk or MQTT over Wi-Fi.',
        regular_price: 1999,
        discounted_price: 1499,
        stock_quantity: 25,
        brand: 'VK Technology',
        gst_rate: 18,
        hsn_code: '85437099',
        specifications: {
            'Project Category': 'IoT & Environmental',
            'Controller': 'ESP32 Dual-Core Wi-Fi + BLE (30-Pin)',
            'Climate Sensor': 'DHT22 Digital Temp & Humidity Sensor',
            'Pressure Sensor': 'BMP280 Barometric & Altitude Sensor (I2C)',
            'Display': '0.96 inch I2C OLED Display (128x64)',
            'Difficulty': 'Intermediate (3-4 Hours)'
        },
        features: [
            'Real-time cloud logging via Wi-Fi alongside crisp local OLED readout',
            'High-accuracy DHT22 and BMP280 I2C environmental sensing',
            'Complete firmware, circuit diagram, and breadboard included'
        ],
        compatibility: 'Arduino IDE, ESP-IDF, Blynk IoT, ThingsBoard, MQTT',
        package_contents: [
            '1x ESP32 Development Board (30-pin)',
            '1x DHT22 Digital Temperature & Humidity Sensor',
            '1x BMP280 Barometric Pressure & Altitude Sensor',
            '1x 0.96 inch I2C Monochrome OLED Display (128x64)',
            '1x Half-size Solderless Breadboard & Jumper Wires',
            '1x Circuit Diagram & Source Code Access Card'
        ],
        shipping_weight_grams: 320,
        estimated_dispatch_days: 1,
        is_featured: 1,
        ratings_count: 15,
        average_rating: 4.8,
        images: [
            'https://images.unsplash.com/photo-1517077304055-6e89abbf09b0?auto=format&fit=crop&w=800&q=80'
        ]
    },
    {
        project_slug: 'obstacle-avoiding-robot',
        project_category: 'Robotics & STEM',
        name: 'Obstacle Avoiding Robot Complete DIY Project Kit',
        slug: 'obstacle-avoiding-robot-diy-kit',
        sku: 'VK-PRJ-003',
        category_slug: 'robotics-kits',
        subcategory: 'Robotics & STEM',
        short_description: 'Autonomous 2WD robot kit with Arduino Uno, L298N motor driver, HC-SR04 ultrasonic sensor, SG90 scanning servo, chassis & code.',
        description: 'Complete STEM Robotics kit for building a collision-free autonomous rover. An HC-SR04 sonar sensor mounted atop an SG90 servo turret scans left and right whenever an obstacle is detected within 25 cm, steering dynamically using an L298N motor driver.',
        regular_price: 2499,
        discounted_price: 1899,
        stock_quantity: 35,
        brand: 'VK Technology',
        gst_rate: 18,
        hsn_code: '85437099',
        specifications: {
            'Project Category': 'Robotics & STEM',
            'Controller': 'Arduino Uno R3 Compatible + USB Cable',
            'Motor Driver': 'L298N Dual H-Bridge (2A/channel)',
            'Distance Sensor': 'HC-SR04 Ultrasonic (2cm - 400cm)',
            'Turret Actuator': 'TowerPro SG90 9g Micro Servo Motor',
            'Difficulty': 'Beginner (2-4 Hours)'
        },
        features: [
            'No soldering required — plug-and-play jumper harness included',
            '180-degree servo ultrasonic scanning selects widest clear path',
            'Ideal for engineering, polytechnic & school STEM competitions'
        ],
        compatibility: 'Arduino IDE',
        package_contents: [
            '1x Arduino Uno R3 Compatible Board with USB Cable',
            '1x L298N Dual H-Bridge Motor Driver Module',
            '1x HC-SR04 Ultrasonic Distance Sensor',
            '1x SG90 9g Micro Servo Motor',
            '1x 2WD Smart Robot Chassis Kit with TT Motors & Wheels',
            '1x Dual Battery Holder with Switch & Jumper Wires',
            '1x Complete Source Code & Wiring Manual'
        ],
        shipping_weight_grams: 620,
        estimated_dispatch_days: 1,
        is_featured: 1,
        ratings_count: 24,
        average_rating: 4.9,
        images: [
            'https://images.unsplash.com/photo-1485827404703-89b55fcc595e?auto=format&fit=crop&w=800&q=80'
        ]
    },
    {
        project_slug: 'bluetooth-controlled-car',
        project_category: 'Robotics & Wireless',
        name: 'Bluetooth Controlled Car Complete DIY Project Kit',
        slug: 'bluetooth-controlled-car-diy-kit',
        sku: 'VK-PRJ-004',
        category_slug: 'robotics-kits',
        subcategory: 'Robotics & Wireless',
        short_description: 'Wireless smartphone-controlled 4WD robotic car kit featuring Arduino Uno, HC-05 Bluetooth module, L298N driver & rechargeable power setup.',
        description: 'Build a wireless Bluetooth RC robot car controlled from any Android smartphone. Commands for Forward, Reverse, Left, Right, Stop, and PWM speed are received over the HC-05 UART Bluetooth transceiver and driven through four high-torque TT gear motors.',
        regular_price: 2299,
        discounted_price: 1749,
        stock_quantity: 30,
        brand: 'VK Technology',
        gst_rate: 18,
        hsn_code: '85437099',
        specifications: {
            'Project Category': 'Robotics & Wireless',
            'Controller': 'Arduino Uno R3 Compatible Board',
            'Wireless': 'HC-05 Bluetooth Serial UART Transceiver',
            'Chassis': '4WD Heavy-Duty Acrylic Chassis + 4x TT Motors',
            'Motor Driver': 'L298N Dual H-Bridge Module',
            'Difficulty': 'Beginner (2-3 Hours)'
        },
        features: [
            'Compatible with VK Robotics Remote companion app & standard Bluetooth RC apps',
            'High-traction 4WD drivetrain with rubber grip tires',
            'Full Arduino sketch, wiring diagram and assembly hardware included'
        ],
        compatibility: 'Arduino IDE, Android Bluetooth Serial Apps',
        package_contents: [
            '1x Arduino Uno R3 Compatible Board with USB Cable',
            '1x HC-05 Wireless Bluetooth Serial Module',
            '1x L298N Dual H-Bridge Motor Driver',
            '1x 4WD Smart Robot Chassis Kit with 4 Motors & Wheels',
            '1x 18650 Battery Holder Pack & Jumper Wires',
            '1x Complete Arduino Code & Assembly Guide'
        ],
        shipping_weight_grams: 680,
        estimated_dispatch_days: 1,
        is_featured: 1,
        ratings_count: 19,
        average_rating: 4.9,
        images: [
            'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&w=800&q=80'
        ]
    },
    {
        project_slug: 'esp32-cam-security-surveillance',
        project_category: 'IoT & Security',
        name: 'ESP32-CAM Security Surveillance Complete DIY Project Kit',
        slug: 'esp32-cam-security-surveillance-diy-kit',
        sku: 'VK-PRJ-005',
        category_slug: 'ai-and-machine-learning-kits',
        subcategory: 'IoT & Security',
        short_description: 'Wireless Wi-Fi video surveillance kit with ESP32-CAM (OV2640 2MP), FTDI serial programmer, HC-SR501 PIR motion sensor & power adapter.',
        description: 'Create a compact Wi-Fi security camera with live MJPEG streaming, motion-triggered snapshot capture via an HC-SR501 passive infrared detector, local MicroSD storage, and easy firmware flashing using the bundled USB-TTL programmer.',
        regular_price: 1799,
        discounted_price: 1399,
        stock_quantity: 25,
        brand: 'VK Technology',
        gst_rate: 18,
        hsn_code: '85437099',
        specifications: {
            'Project Category': 'IoT & Security',
            'Camera Board': 'ESP32-CAM with OV2640 2MP Camera',
            'Programmer': 'FT232RL FTDI USB-to-TTL Serial Adapter',
            'Motion Sensor': 'HC-SR501 PIR Pyroelectric Infrared Sensor',
            'Storage': 'MicroSD Slot (Supports TF cards)',
            'Difficulty': 'Intermediate (3-4 Hours)'
        },
        features: [
            'Built-in HTTP MJPEG live video streaming server over local Wi-Fi',
            'Automatic snapshot recording triggered by PIR human motion detection',
            'Includes dedicated FTDI serial programmer and stable 5V power adapter'
        ],
        compatibility: 'Arduino IDE, ESP-WHO, Home Assistant',
        package_contents: [
            '1x ESP32-CAM Development Board with OV2640 Camera',
            '1x FT232RL FTDI USB to TTL Serial Programmer',
            '1x HC-SR501 PIR Motion Sensor Module',
            '1x 5V 2A DC Micro-USB Power Adapter',
            '1x Jumper Wire Set & Firmware Code Guide'
        ],
        shipping_weight_grams: 280,
        estimated_dispatch_days: 1,
        is_featured: 1,
        ratings_count: 14,
        average_rating: 4.8,
        images: [
            'https://images.unsplash.com/photo-1553406830-ef2513450d76?auto=format&fit=crop&w=800&q=80'
        ]
    },
    {
        project_slug: 'smart-home-automation-relay-blynk',
        project_category: 'Home Automation',
        name: 'Smart Home Automation with Relay & Blynk Complete DIY Project Kit',
        slug: 'smart-home-automation-relay-blynk-diy-kit',
        sku: 'VK-PRJ-006',
        category_slug: 'iot-development-kits',
        subcategory: 'Home Automation',
        short_description: '4-channel Wi-Fi home appliance automation kit with NodeMCU ESP8266, 4-ch 5V optocoupler relay, AC-DC supply module & switches.',
        description: 'Control up to 4 lights, fans, or AC household appliances from your smartphone anywhere via Blynk Cloud. Includes HLK-PM01 compact step-down power module and manual override switches for reliable offline + online dual control.',
        regular_price: 1899,
        discounted_price: 1449,
        stock_quantity: 25,
        brand: 'VK Technology',
        gst_rate: 18,
        hsn_code: '85437099',
        specifications: {
            'Project Category': 'Home Automation',
            'Controller': 'NodeMCU ESP8266 Wi-Fi Development Board',
            'Relay Board': '4-Channel 5V Optocoupler Relay (10A 250V AC)',
            'Power Module': 'HLK-PM01 230V AC to 5V DC Isolated Module',
            'Manual Control': '4x Push / Toggle Switches Supported',
            'Difficulty': 'Intermediate (3-5 Hours)'
        },
        features: [
            'Dual control: smartphone Blynk dashboard + physical manual override switches',
            'High-isolation optocoupler relay channels rated up to 10A per load',
            'Synced state feedback so physical switch presses update the app UI'
        ],
        compatibility: 'Arduino IDE, Blynk IoT Cloud, Google Home / Alexa webhooks',
        package_contents: [
            '1x NodeMCU ESP8266 Wi-Fi Development Board',
            '1x 4-Channel 5V Optocoupler Relay Module',
            '1x HLK-PM01 230V AC to 5V DC Step Down Module',
            '4x Tactile Push Buttons',
            '1x Breadboard, Jumper Wires & Blynk Firmware Guide'
        ],
        shipping_weight_grams: 380,
        estimated_dispatch_days: 1,
        is_featured: 1,
        ratings_count: 16,
        average_rating: 4.9,
        images: [
            'https://images.unsplash.com/photo-1558002038-1055907df827?auto=format&fit=crop&w=800&q=80'
        ]
    },
    {
        project_slug: 'rfid-attendance-door-lock-system',
        project_category: 'Embedded Security',
        name: 'RFID Attendance & Door Lock System Complete DIY Project Kit',
        slug: 'rfid-attendance-door-lock-system-diy-kit',
        sku: 'VK-PRJ-007',
        category_slug: 'student-diy-project-kits',
        subcategory: 'Embedded Security',
        short_description: '13.56MHz RC522 RFID door access & attendance kit with Arduino Uno, 12V electric solenoid latch, 5V relay module & 16x2 I2C LCD display.',
        description: 'Complete embedded security access control and attendance system. Authorized 13.56 MHz RFID cards and keyfobs trigger a 12V electronic solenoid door lock through an opto-isolated relay while greeting authorized users on a 16x2 I2C LCD.',
        regular_price: 1999,
        discounted_price: 1549,
        stock_quantity: 30,
        brand: 'VK Technology',
        gst_rate: 18,
        hsn_code: '85437099',
        specifications: {
            'Project Category': 'Embedded Security',
            'Controller': 'Arduino Uno R3 Compatible Board',
            'RFID Reader': 'RC522 13.56MHz SPI Reader + Card & Keyfob',
            'Lock Actuator': '12V DC Solenoid Electric Door Lock Latch',
            'Display': '16x2 Character LCD with I2C Backpack',
            'Difficulty': 'Intermediate (3-4 Hours)'
        },
        features: [
            'Includes pre-paired RFID Card + Key Fob ready for UID registration',
            '16x2 LCD with 4-wire I2C interface shows instant Access Granted/Denied alerts',
            'Heavy-duty 12V DC solenoid latch with relay isolation'
        ],
        compatibility: 'Arduino IDE (MFRC522 & LiquidCrystal_I2C libraries)',
        package_contents: [
            '1x Arduino Uno R3 Compatible Board with USB Cable',
            '1x RC522 13.56MHz RFID Reader + Card & Key Fob',
            '1x 12V DC Solenoid Electric Door Lock Latch',
            '1x 1-Channel 5V Relay Module with Optocoupler',
            '1x 16x2 Character LCD with I2C Module',
            '1x Jumper Wires, Source Code & Project Manual'
        ],
        shipping_weight_grams: 580,
        estimated_dispatch_days: 1,
        is_featured: 1,
        ratings_count: 17,
        average_rating: 4.9,
        images: [
            'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80'
        ]
    },
    {
        project_slug: 'gps-tracking-device-gsm-module',
        project_category: 'Telemetry & IoT',
        name: 'GPS Tracking Device with GSM Module Complete DIY Project Kit',
        slug: 'gps-tracking-device-gsm-module-diy-kit',
        sku: 'VK-PRJ-008',
        category_slug: 'communication-modules',
        subcategory: 'Telemetry & IoT',
        short_description: 'Real-time vehicle & asset tracker DIY kit with Arduino Nano, u-blox NEO-6M GPS antenna, SIM800L GSM module & LM2596 power regulator.',
        description: 'Build an autonomous GSM + GPS location tracking unit. The NEO-6M receiver captures real-time satellite latitude/longitude coordinates while the SIM800L quad-band cellular module responds to authorized SMS/ring queries with instant clickable Google Maps links.',
        regular_price: 2699,
        discounted_price: 2199,
        stock_quantity: 20,
        brand: 'VK Technology',
        gst_rate: 18,
        hsn_code: '85437099',
        specifications: {
            'Project Category': 'Telemetry & IoT',
            'Controller': 'Arduino Nano V3 Microcontroller',
            'GPS Receiver': 'u-blox NEO-6M with Active Ceramic Antenna',
            'Cellular GSM': 'SIM800L Quad-Band Micro-SIM Module',
            'Power Regulation': 'LM2596 DC-DC Buck Converter (4.0V 2A rated)',
            'Difficulty': 'Advanced (4-6 Hours)'
        },
        features: [
            'Sends clickable Google Maps coordinates directly over GSM SMS',
            'Dedicated LM2596 buck converter supplies clean peak current for SIM800L bursts',
            'TinyGPS++ NMEA parsing firmware and wiring schematic included'
        ],
        compatibility: 'Arduino IDE (TinyGPSPlus, SoftwareSerial)',
        package_contents: [
            '1x Arduino Nano V3 Microcontroller with Cable',
            '1x u-blox NEO-6M GPS Module with Ceramic Antenna',
            '1x SIM800L GPRS GSM Quad-Band Module with Helical Antenna',
            '1x LM2596 DC-DC Step Down Buck Converter',
            '1x Breadboard, Jumper Wires & Full Tracking Firmware'
        ],
        shipping_weight_grams: 340,
        estimated_dispatch_days: 1,
        is_featured: 1,
        ratings_count: 11,
        average_rating: 4.8,
        images: [
            'https://images.unsplash.com/photo-1597733336794-12d05021d510?auto=format&fit=crop&w=800&q=80'
        ]
    },
    {
        project_slug: 'soil-moisture-sensor-oled-display',
        project_category: 'STEM & Agriculture',
        name: 'Soil Moisture Sensor with OLED Display Complete DIY Project Kit',
        slug: 'soil-moisture-sensor-oled-display-diy-kit',
        sku: 'VK-PRJ-009',
        category_slug: 'sensors-and-modules',
        subcategory: 'STEM & Agriculture',
        short_description: 'Portable digital soil moisture meter kit featuring Arduino Nano V3, capacitive soil probe v1.2, 0.96" I2C OLED display & battery snap.',
        description: 'Pocket-friendly precision moisture analyzer for potted plants, hydroponics, and agriculture STEM labs. Converts analog probe readings into crisp percentage metrics and bar graphs rendered on a high-contrast 0.96 inch I2C OLED screen.',
        regular_price: 1299,
        discounted_price: 999,
        stock_quantity: 40,
        brand: 'VK Technology',
        gst_rate: 18,
        hsn_code: '85437099',
        specifications: {
            'Project Category': 'STEM & Agriculture',
            'Controller': 'Arduino Nano V3 (CH340G)',
            'Sensor': 'Capacitive Soil Moisture Sensor v1.2',
            'Display': '0.96 inch I2C Monochrome OLED (128x64)',
            'Power': '9V Battery Snap with On/Off Switch',
            'Difficulty': 'Beginner (1-2 Hours)'
        },
        features: [
            'Corrosion-proof capacitive sensing eliminates electrolysis wear',
            'Real-time graphical moisture percentage bar on crisp OLED screen',
            'Compact portable design powered cleanly via 9V battery or USB'
        ],
        compatibility: 'Arduino IDE (Adafruit_SSD1306)',
        package_contents: [
            '1x Arduino Nano V3 (CH340G)',
            '1x Capacitive Soil Moisture Sensor v1.2',
            '1x 0.96 inch I2C OLED Display (128x64)',
            '1x 9V Battery Snap with On/Off Switch',
            '1x Jumper Wires, Code & Calibration Guide'
        ],
        shipping_weight_grams: 220,
        estimated_dispatch_days: 1,
        is_featured: 0,
        ratings_count: 13,
        average_rating: 4.8,
        images: [
            'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80'
        ]
    },
    {
        project_slug: 'air-quality-monitoring-system-mq135',
        project_category: 'Environmental Monitoring',
        name: 'Air Quality Monitoring System (MQ135) Complete DIY Project Kit',
        slug: 'air-quality-monitoring-system-mq135-diy-kit',
        sku: 'VK-PRJ-010',
        category_slug: 'sensors-and-modules',
        subcategory: 'Environmental Monitoring',
        short_description: 'Indoor air pollution & gas hazard monitor kit with Arduino Uno, MQ-135 gas sensor, 16x2 I2C LCD, active buzzer & warning LEDs.',
        description: 'Detect ammonia, benzene, smoke, CO2 concentration, and indoor air quality index in real time. Displays Air Quality PPM metrics cleanly on an I2C 16x2 LCD while triggering status LEDs and an active piezo alarm when thresholds are exceeded.',
        regular_price: 1499,
        discounted_price: 1149,
        stock_quantity: 30,
        brand: 'VK Technology',
        gst_rate: 18,
        hsn_code: '85437099',
        specifications: {
            'Project Category': 'Environmental Monitoring',
            'Controller': 'Arduino Uno R3 Compatible Board',
            'Gas Sensor': 'MQ-135 Hazardous Gas & Air Quality Module',
            'Display': '16x2 Character LCD with I2C Backpack',
            'Alerts': '5V Active Buzzer + Red/Green Indicator LEDs',
            'Difficulty': 'Beginner (2-3 Hours)'
        },
        features: [
            'Detects CO2, smoke, NH3, alcohol, and benzene air contaminants',
            'Immediate visual + audible alarm when indoor AQI degrades',
            'Calibration guide, Arduino code, and schematic diagram included'
        ],
        compatibility: 'Arduino IDE',
        package_contents: [
            '1x Arduino Uno R3 Compatible Board with USB Cable',
            '1x MQ-135 Gas & Air Quality Sensor Module',
            '1x 16x2 Character LCD with I2C Backpack',
            '1x 5V Active Buzzer Module',
            '2x Red & Green LEDs + Resistors + Jumper Wires',
            '1x Project Code & Circuit Diagram'
        ],
        shipping_weight_grams: 340,
        estimated_dispatch_days: 1,
        is_featured: 0,
        ratings_count: 10,
        average_rating: 4.8,
        images: [
            'https://images.unsplash.com/photo-1553406830-ef2513450d76?auto=format&fit=crop&w=800&q=80'
        ]
    },
    {
        project_slug: 'smart-dustbin-ultrasonic-servo',
        project_category: 'DIY & STEM Projects',
        name: 'Smart Dustbin with Ultrasonic Sensor & Servo Complete DIY Project Kit',
        slug: 'smart-dustbin-ultrasonic-servo-diy-kit',
        sku: 'VK-PRJ-011',
        category_slug: 'student-diy-project-kits',
        subcategory: 'DIY & STEM Projects',
        short_description: 'Touchless automatic smart trash bin electronics kit with Arduino Nano, HC-SR04 ultrasonic sensor, TowerPro SG90 servo & battery holder.',
        description: 'Popular school and engineering STEM automation project for touch-free sanitation. When your hand approaches within 15cm of the ultrasonic sensor, the Arduino signals the SG90 servo to smoothly raise the bin lid and closes automatically after 4 seconds.',
        regular_price: 1399,
        discounted_price: 1049,
        stock_quantity: 35,
        brand: 'VK Technology',
        gst_rate: 18,
        hsn_code: '85437099',
        specifications: {
            'Project Category': 'DIY & STEM Projects',
            'Controller': 'Arduino Nano V3 Microcontroller',
            'Sensor': 'HC-SR04 Ultrasonic Proximity Sensor',
            'Actuator': 'TowerPro SG90 9g Micro Servo Motor',
            'Power': '4x AA Battery Holder with DC Jack',
            'Difficulty': 'Beginner (1-2 Hours)'
        },
        features: [
            'Fast solderless assembly ideal for school science fairs & STEM workshops',
            'Smooth PWM lid actuation prevents jarring slams',
            'Pre-written Arduino sketch & easy pinout guide included'
        ],
        compatibility: 'Arduino IDE',
        package_contents: [
            '1x Arduino Nano V3 Microcontroller with Cable',
            '1x HC-SR04 Ultrasonic Sensor Module',
            '1x TowerPro SG90 9g Micro Servo Motor with Horns',
            '1x 4x AA Battery Holder with DC Jack',
            '1x Jumper Wires & Step-by-Step Guide'
        ],
        shipping_weight_grams: 260,
        estimated_dispatch_days: 1,
        is_featured: 0,
        ratings_count: 21,
        average_rating: 4.9,
        images: [
            'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&w=800&q=80'
        ]
    },
    {
        project_slug: 'smart-energy-meter-lcd-display',
        project_category: 'Power Electronics',
        name: 'Smart Energy Meter with LCD Display Complete DIY Project Kit',
        slug: 'smart-energy-meter-lcd-display-diy-kit',
        sku: 'VK-PRJ-012',
        category_slug: 'student-diy-project-kits',
        subcategory: 'Power Electronics',
        short_description: 'AC voltage, current & wattage energy meter project kit with Arduino Uno, ACS712 20A Hall sensor, ZMPT101B AC voltage sensor & I2C LCD.',
        description: 'Accurately monitor live AC RMS voltage, load current (up to 20A), real power in Watts, and cumulative kilowatt-hour (kWh) energy consumption. Combines an optically isolated ZMPT101B transformer with an ACS712 Hall-effect current sensor and crisp I2C LCD.',
        regular_price: 1899,
        discounted_price: 1499,
        stock_quantity: 25,
        brand: 'VK Technology',
        gst_rate: 18,
        hsn_code: '85437099',
        specifications: {
            'Project Category': 'Power Electronics',
            'Controller': 'Arduino Uno R3 Compatible Board',
            'Current Sensor': 'ACS712 20A Hall-Effect Isolated Module',
            'Voltage Sensor': 'ZMPT101B AC Single-Phase Voltage Transformer',
            'Display': '16x2 Character LCD with I2C Backpack',
            'Difficulty': 'Intermediate (3-4 Hours)'
        },
        features: [
            'Non-invasive Hall-effect current & transformer voltage isolation',
            'Computes live Watts, VRMS, IRMS, and accumulated energy cost readout',
            'Approved B.Tech / EEE / ECE final-year power electronics mini-project'
        ],
        compatibility: 'Arduino IDE (EmonLib)',
        package_contents: [
            '1x Arduino Uno R3 Compatible Board with USB Cable',
            '1x ACS712 20A Current Sensor Module',
            '1x ZMPT101B AC Voltage Sensor Module',
            '1x 16x2 Character LCD with I2C Backpack',
            '1x Jumper Wires & Full Calibration Code'
        ],
        shipping_weight_grams: 360,
        estimated_dispatch_days: 1,
        is_featured: 1,
        ratings_count: 12,
        average_rating: 4.8,
        images: [
            'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=800&q=80'
        ]
    }
];
exports.PROJECT_SLUG_TO_PRODUCT_SKU = Object.fromEntries(exports.PROJECT_KIT_PRODUCTS.map(p => [p.project_slug, p.sku]));
