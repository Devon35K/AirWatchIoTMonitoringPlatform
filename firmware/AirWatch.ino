/*
 AirWatch v3.3 MODERN LANDSCAPE + STARTUP CHIME — ESP32-S3-N16R8
 Original GPIO assignments and original device functions retained.
 Features: Modern 320x240 TFT, five swipe pages, Bluetooth Low Energy
 sensor updates and remote controls.
 Hardware outputs GPIO6/7 MUST drive appropriate transistor/MOSFET stages;
 never connect a motor or high-current buzzer directly to an ESP32 GPIO.
*/
#include <Arduino.h>
#include <Wire.h>
#include <SPI.h>
#include <Preferences.h>
#include <time.h>
#include <Adafruit_GFX.h>
#include <Adafruit_ILI9341.h>
#include <XPT2046_Touchscreen.h>
#include <Adafruit_NeoPixel.h>
#include <SensirionI2cScd4x.h>
#include <math.h>
#include <sys/time.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>
#include <WiFi.h>
#include "esp_http_client.h"
// Include the ESP-IDF root-certificate bundle only when the build enables it.
#if CONFIG_MBEDTLS_CERTIFICATE_BUNDLE
#include "esp_crt_bundle.h"
#endif

// Cloud credentials are optional; an example header can provide them locally.
#if defined(__has_include)
#if __has_include("cloud_secrets.h")
#include "cloud_secrets.h"
#endif
#endif
#ifndef AIRWATCH_CLOUD_API_URL
#define AIRWATCH_CLOUD_API_URL ""
#endif
#ifndef AIRWATCH_DEVICE_TOKEN
#define AIRWATCH_DEVICE_TOKEN ""
#endif

// Pin assignments keep the original wiring for sensors, display, inputs, and outputs.
#define PIN_SDA 4
#define PIN_SCL 5
#define TFT_CS 10
#define TFT_DC 14
#define TFT_RST 21
#define TOUCH_CS 16
#define SD_CS 17
#define BUTTON_PIN 1
#define MUTE_PIN 2
#define FAN_PIN 6
#define BUZZER_PIN 7
#define NEOPIXEL_PIN 18
#define SPI_SCK 12
#define SPI_MOSI 11
#define SPI_MISO 13
#define TFT_WIDTH 320
#define TFT_HEIGHT 240

// RGB565 color palette shared by the TFT screens and selected dashboard theme.
uint16_t BG, PANEL, PANEL2, CYAN, GREEN, YELLOW, ORANGE, RED, WHITE=0xFFFF, NAVY, GREY, DARKGREY, BLUE, TEXT;
String displayTheme="dark";
// Select matching palette values for the requested light or dark display theme.
void applyDisplayTheme(const String& theme) {
  displayTheme=theme=="dark"?"dark":"light";
  if(displayTheme=="dark") {
    BG=0x08A3; PANEL=0x08E5; PANEL2=0x2229; CYAN=0x05BA;
    GREEN=0x25EB; YELLOW=0xFCA1; ORANGE=0xFB64; RED=0xE222;
    NAVY=0x08A3; GREY=0x94B6; DARKGREY=0x4208; BLUE=0x363F; TEXT=0xEF5E;
  } else {
    BG=0xF7BE; PANEL=0xFFFF; PANEL2=0xE71E; CYAN=0x05BA;
    GREEN=0x25EB; YELLOW=0xFCA1; ORANGE=0xFB64; RED=0xE222;
    NAVY=0x1128; GREY=0x6BD1; DARKGREY=0x9CD3; BLUE=0x363F; TEXT=NAVY;
  }
}

// Hardware driver instances bind each library to the configured ESP32 pins/bus.
Adafruit_ILI9341 tft(TFT_CS,TFT_DC,TFT_RST);
XPT2046_Touchscreen touch(TOUCH_CS);
Adafruit_NeoPixel pixels(1,NEOPIXEL_PIN,NEO_GRB+NEO_KHZ800);
SensirionI2cScd4x scd4x;
Preferences prefs;

// Enumerated UI pages and fan modes keep state values explicit and compact.
enum Page : uint8_t { PAGE_HOME=0, PAGE_CLOCK=1, PAGE_BLUETOOTH=2, PAGE_TIME=3, PAGE_WEBSITE=4 };
const int PAGE_COUNT=5;
enum FanMode : uint8_t { FAN_AUTO=0, FAN_FORCE_ON=1, FAN_FORCE_OFF=2 };
Page currentPage=PAGE_HOME;
FanMode fanMode=FAN_AUTO;
// Current device state and CO2 alarm thresholds used by outputs and status screens.
bool systemOn=true, soundEnabled=true, fanOn=false, buzzerActive=false, beepState=false, sensorOK=false;
uint16_t co2ppm=0;
float temperatureC=NAN, humidityRH=NAN;
float fanOnTemp=30.0f, fanOffTemp=28.0f;
uint16_t alarmOnPPM=2000, alarmOffPPM=1800;
const uint16_t ALARM_HYSTERESIS_PPM=200;
const uint16_t ALARM_MIN_ON_PPM=600, ALARM_MAX_ON_PPM=40000;
// Millisecond markers schedule sensor reads, screen refreshes, and buzzer toggles.
unsigned long lastSensorPoll=0,lastDisplayUpdate=0,lastBeepToggle=0;
const uint16_t ALARM_PATTERN_MS[]={120,100,120,100,360,700};
uint8_t alarmPatternStep=0;
bool alarmPatternStarted=false;
// Reading timestamps and wrap-safe uptime bookkeeping for status/history records.
uint32_t latestSampleMillis=0;
uint32_t latestReadingEpoch=0;
uint64_t uptimeMs64=0;
uint32_t previousMillis32=0;
bool pageNeedsDraw=true,pauseScreenNeedsDraw=false;

// Pre-encoded version-4 QR modules (error correction M) for the AirWatch website.
const uint64_t WEBSITE_QR_ROWS[33]={
  0x1fdcc6f7fULL,0x104e45041ULL,0x175c5b55dULL,0x17595a65dULL,0x1752dc15dULL,
  0x1051f5c41ULL,0x1fd55557fULL,0x000a67200ULL,0x07eec4abdULL,0x158eff8caULL,
  0x0bd78065fULL,0x148dd8d56ULL,0x1b47dd2e4ULL,0x1c10f6b26ULL,0x1a52f8b97ULL,
  0x0bb486f58ULL,0x1ecaad48bULL,0x1d909e10dULL,0x156d42ad0ULL,0x1609781bbULL,
  0x1eceaa7eeULL,0x1daaa26a6ULL,0x1fd035133ULL,0x110aba8e9ULL,0x06d1471f9ULL,
  0x000775b18ULL,0x1fdeee955ULL,0x10595f915ULL,0x1757773faULL,0x175babf32ULL,
  0x175eae2eaULL,0x1045ce459ULL,0x1fc898a98ULL
};

// Set false to disable the startup confirmation sounds.
const bool STARTUP_SOUND_ENABLED = true;
bool startupSoundAllowed = true;
uint8_t bootProgress = 0;

// Volatile circular history stores recent sensor samples only until restart.
const size_t HISTORY_CAP=360;
struct Sample { uint32_t uptimeSec; uint32_t epoch; uint16_t ppm; int16_t temp10; uint16_t rh10; };
Sample history[HISTORY_CAP];
size_t historyHead=0,historySize=0;

// Raw touchscreen calibration and gesture timing limits map touches to screen pixels.
const int TOUCH_X_MIN=200, TOUCH_X_MAX=3800, TOUCH_Y_MIN=240, TOUCH_Y_MAX=3800;
const bool TOUCH_SWAP_XY=true,TOUCH_INVERT_X=true,TOUCH_INVERT_Y=true;
const int SWIPE_MIN_PX=60;
const unsigned long SWIPE_MAX_MS=1200,TOUCH_RELEASE_MS=60;
// Touch tracking records the gesture start and latest sampled position/time.
bool touching=false;
int touchStartX=0,touchStartY=0,touchLastX=0,touchLastY=0;
unsigned long touchStartMs=0,touchLastSeenMs=0;
// Button state and debounce timestamps prevent repeated actions from contact bounce.
bool lastButtonState=HIGH,lastMuteState=HIGH;
unsigned long lastButtonChange=0,lastMuteChange=0;
const unsigned long DEBOUNCE_MS=50;
// BLE handles and connection state are populated during Bluetooth initialization.
BLEServer* bleServer=nullptr;
BLECharacteristic* bleStatusCharacteristic=nullptr;
BLECharacteristic* bleControlCharacteristic=nullptr;
volatile bool bleClientConnected=false;
// Persisted Wi-Fi credentials and flags for deferred connection/time-sync work.
String wifiSSID, wifiPassword;
bool wifiConnectRequested=false;
uint32_t wifiReconnectAt=0;
bool ntpSyncRequested=false;
uint32_t lastCloudUploadAt=0;
// BLE control-fragment state reassembles large commands sent as ordered chunks.
String deviceName;
String controlFragmentBuffer;
int controlFragmentSequence=-1;
int controlFragmentCount=0;
int nextControlFragment=0;

// Print text at a fixed TFT coordinate with a chosen size and color.
void textAt(const String& s, int x, int y, uint8_t sz, uint16_t color) {
  tft.setTextWrap(false);
  tft.setTextSize(sz);
  tft.setTextColor(color);
  tft.setCursor(x,y);
  tft.print(s);
}
// Center text approximately using the current built-in font's fixed character width.
void centerAt(const String& s, int x, int y, uint8_t sz, uint16_t color) {
  textAt(s, x - (int)s.length()*3*sz, y, sz, color);
}
// Draw a rounded card using the current panel fill and outline colors.
void panel(int x,int y,int w,int h) {
  tft.fillRoundRect(x,y,w,h,11,PANEL);
  tft.drawRoundRect(x,y,w,h,11,PANEL2);
}
// Render small uppercase-style labels using the shared muted text color.
void labelCaps(const String& s, int x, int y) { textAt(s,x,y,1,GREY); }
// 64-by-64 monochrome AirWatch logo bitmap stored in flash to save RAM.
const uint8_t AIRWATCH_LOGO_BITMAP[] PROGMEM = {
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x1E, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x7F, 0x80, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0xFF, 0xC0, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x01, 0xFF, 0xE0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x03, 0xFF, 0xF0, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x03, 0xF3, 0xF0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x07, 0xE1, 0xF8, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x07, 0xC0, 0xF8, 0x00, 0x00, 0x00, 0x00, 0x00, 0x03, 0xC0, 0xF8, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0xF8, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xF8, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x01, 0xF0, 0x00, 0x00, 0x00, 0x03, 0xFF, 0xFF, 0xFF, 0xF0, 0x00, 0x00,
  0x00, 0x07, 0xFF, 0xFF, 0xFF, 0xE0, 0x00, 0x00, 0x00, 0x07, 0xFF, 0xFF, 0xFF, 0xE0, 0x00, 0x00,
  0x00, 0x07, 0xFF, 0xFF, 0xFF, 0xC0, 0x00, 0x00, 0x00, 0x07, 0xFF, 0xFF, 0xFF, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xE0, 0x00,
  0x01, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xF8, 0x00, 0x01, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFC, 0x00,
  0x01, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFE, 0x00, 0x00, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x3F, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x1F, 0x00,
  0x00, 0x00, 0x00, 0x06, 0x00, 0x00, 0x1F, 0x00, 0x00, 0x07, 0xFF, 0xFF, 0xC0, 0x38, 0x0F, 0x80,
  0x00, 0x07, 0xFF, 0xFF, 0xF0, 0x7C, 0x0F, 0x00, 0x00, 0x07, 0xFF, 0xFF, 0xF8, 0x7C, 0x1F, 0x00,
  0x00, 0x07, 0xFF, 0xFF, 0xFC, 0x7E, 0x3F, 0x00, 0x00, 0x00, 0x00, 0x01, 0xFC, 0x3F, 0xFF, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x7C, 0x3F, 0xFE, 0x00, 0x00, 0x00, 0x00, 0x00, 0x3E, 0x1F, 0xFC, 0x00,
  0x00, 0x00, 0x00, 0x60, 0x3E, 0x0F, 0xF8, 0x00, 0x00, 0x00, 0x00, 0xF0, 0x3E, 0x03, 0xE0, 0x00,
  0x00, 0x00, 0x00, 0xF0, 0x3E, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xF8, 0x7E, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0xFC, 0xFC, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xFF, 0xFC, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x7F, 0xF8, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x3F, 0xF0, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x1F, 0xE0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x03, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
};
// Scale and draw the flash-resident logo bitmap as horizontal runs of white pixels.
void drawAirWatchLogo(int x, int y, int size) {
  if(size<=0)return;
  const int radius=size*12/40;
  tft.fillRoundRect(x,y,size,size,radius,0x1148);
  for(int dy=0;dy<size;dy++){
    const int sourceY=dy*64/size;
    int runStart=-1;
    for(int dx=0;dx<=size;dx++){
      bool mark=false;
      if(dx<size){
        const int sourceX=dx*64/size;
        const uint8_t bits=pgm_read_byte(&AIRWATCH_LOGO_BITMAP[sourceY*8+sourceX/8]);
        mark=(bits&(0x80>>(sourceX&7)))!=0;
      }
      if(mark&&runStart<0)runStart=dx;
      else if(!mark&&runStart>=0){
        tft.drawFastHLine(x+runStart,y+dy,dx-runStart,WHITE);
        runStart=-1;
      }
    }
  }
}
// Show the current page among the small navigation indicators.
void navDots() {
  for(int i=0;i<PAGE_COUNT;i++) {
    int x=270+i*11;
    tft.fillCircle(x,16,i==(int)currentPage?3:2,i==(int)currentPage?CYAN:DARKGREY);
  }
}
// Draw the common page title, logo, subtitle, and top navigation indicators.
void header(const char* subtitle) {
  tft.fillRect(0,0,320,43,BG);
  drawAirWatchLogo(11,7,25);
  textAt("AIRWATCH",39,8,2,TEXT);
  labelCaps(subtitle,40,29);
  navDots();
  tft.drawFastHLine(10,42,300,PANEL2);
}
// Draw the common bottom hint and page indicators.
void footer(const char* hint) {
  tft.fillRect(0,223,320,17,BG);
  tft.drawFastHLine(11,220,298,PANEL2);
  labelCaps(hint,13,227);
  for(int i=0;i<PAGE_COUNT;i++) tft.fillCircle(273+i*10,231,i==(int)currentPage?3:2,i==(int)currentPage?CYAN:DARKGREY);
}
// Deselect all SPI peripherals so only the next requested device uses the bus.
void deselectSPI(){digitalWrite(TFT_CS,HIGH);digitalWrite(TOUCH_CS,HIGH);digitalWrite(SD_CS,HIGH);}
// Convert a CO2 value into the text and color used for air-quality status.
String qualityName(uint16_t c){return c<800?"EXCELLENT":c<1200?"GOOD":c<2000?"POOR":"UNHEALTHY";}
uint16_t qualityColor(uint16_t c){return c<800?GREEN:c<1200?YELLOW:c<2000?ORANGE:RED;}
// Treat readings as usable only after the sensor reports finite, nonzero values.
bool valid(){return sensorOK&&co2ppm>0&&!isnan(temperatureC)&&!isnan(humidityRH);}
// Convert the fan mode enum into the string shared with BLE and cloud status.
const char* fanModeName(){return fanMode==FAN_AUTO?"auto":fanMode==FAN_FORCE_ON?"on":"off";}
// Append the current reading to the circular history buffer, overwriting oldest data.
void addSample(){Sample &s=history[historyHead];s.uptimeSec=(uint32_t)(uptimeMs64/1000ULL);time_t e=time(nullptr);s.epoch=e>1700000000?(uint32_t)e:0;s.ppm=co2ppm;s.temp10=(int16_t)roundf(temperatureC*10);s.rh10=(uint16_t)roundf(humidityRH*10);historyHead=(historyHead+1)%HISTORY_CAP;if(historySize<HISTORY_CAP)historySize++;}
// Apply forced or temperature-hysteresis fan control and write the physical output.
void fanUpdate(){if(!systemOn)fanOn=false;else if(fanMode==FAN_FORCE_ON)fanOn=true;else if(fanMode==FAN_FORCE_OFF)fanOn=false;else if(!isnan(temperatureC)){if(!fanOn&&temperatureC>=fanOnTemp)fanOn=true;else if(fanOn&&temperatureC<=fanOffTemp)fanOn=false;}digitalWrite(FAN_PIN,fanOn?HIGH:LOW);}
// Set the RGB status light from the latest valid CO2 range; turn it off otherwise.
void ledUpdate(){pixels.clear();if(systemOn&&valid()){if(co2ppm<800)pixels.setPixelColor(0,pixels.Color(0,255,0));else if(co2ppm<2000)pixels.setPixelColor(0,pixels.Color(255,180,0));else pixels.setPixelColor(0,pixels.Color(255,0,0));}pixels.show();}
// Latch the alarm on at its upper threshold and clear it below the lower threshold.
void buzzerUpdate(){if(!systemOn||!valid()){buzzerActive=false;}else if(co2ppm>=alarmOnPPM)buzzerActive=true;else if(co2ppm<alarmOffPPM)buzzerActive=false;}
// Repeat a non-blocking short-short-long warning rhythm while the CO2 alarm is active.
void handleBuzzer(){
  if(!systemOn||!soundEnabled||!buzzerActive){
    digitalWrite(BUZZER_PIN,LOW);
    beepState=false;
    alarmPatternStep=0;
    alarmPatternStarted=false;
    lastBeepToggle=millis();
    return;
  }
  const uint32_t now=millis();
  if(!alarmPatternStarted){
    alarmPatternStarted=true;
    alarmPatternStep=0;
    beepState=true;
    digitalWrite(BUZZER_PIN,HIGH);
    lastBeepToggle=now;
    return;
  }
  if(now-lastBeepToggle<ALARM_PATTERN_MS[alarmPatternStep])return;
  lastBeepToggle=now;
  alarmPatternStep=(alarmPatternStep+1)%(sizeof(ALARM_PATTERN_MS)/sizeof(ALARM_PATTERN_MS[0]));
  beepState=(alarmPatternStep%2)==0;
  digitalWrite(BUZZER_PIN,beepState?HIGH:LOW);
}
// Read a ready SCD41 measurement, update outputs, save history, and log the sample.
void readSensor(){if(!sensorOK)return;bool ready=false;int16_t err=scd4x.getDataReadyStatus(ready);if(err||!ready)return;uint16_t c=0;float t=NAN,h=NAN;err=scd4x.readMeasurement(c,t,h);if(err||!c||isnan(t)||isnan(h))return;co2ppm=c;temperatureC=t;humidityRH=h;latestSampleMillis=millis();time_t sampleTime=time(nullptr);latestReadingEpoch=sampleTime>1700000000?(uint32_t)sampleTime:0;addSample();fanUpdate();ledUpdate();buzzerUpdate();Serial.printf("[SCD41] %u ppm, %.1f C, %.1f %%RH\n",co2ppm,temperatureC,humidityRH);}

// -------------------- MODERN 320 x 240 LANDSCAPE UI --------------------
// Active buzzer (not a passive piezo): short on/off chirps, not musical tones.
// Never drive a high-current buzzer directly from an ESP32 pin.
void startupChirp(uint8_t pulses, uint16_t onMs = 45, uint16_t offMs = 65) {
  if (!STARTUP_SOUND_ENABLED || !startupSoundAllowed) return;
  for (uint8_t i = 0; i < pulses; ++i) {
    digitalWrite(BUZZER_PIN, HIGH);
    delay(onMs);
    digitalWrite(BUZZER_PIN, LOW);
    if (i + 1 < pulses) delay(offMs);
  }
  digitalWrite(BUZZER_PIN, LOW);
}

// Paint the branded splash screen and an empty progress bar during initialization.
void startup() {
  bootProgress = 0;
  tft.fillScreen(BG);
  tft.fillRoundRect(106, 22, 108, 105, 24, PANEL);
  tft.drawRoundRect(106, 22, 108, 105, 24, PANEL2);
  drawAirWatchLogo(134, 46, 52);
  centerAt("AIRWATCH", 160, 140, 3, TEXT);
  centerAt("SMART AIR MONITOR", 160, 174, 1, GREY);
  tft.drawRoundRect(32, 209, 256, 13, 5, PANEL2);
  tft.fillRoundRect(35, 212, 250, 7, 3, DARKGREY);
  centerAt("INITIALIZING...", 160, 189, 1, CYAN);
}

// Update the startup message/bar monotonically and optionally play confirmation chirps.
void startupProgress(uint8_t percent, const char* message, uint8_t chirps = 0) {
  if (percent > 100) percent = 100;
  if (percent < bootProgress) percent = bootProgress;
  tft.fillRect(15, 187, 290, 17, BG);
  centerAt(String(message), 160, 189, 1, GREY);
  const int width = (250 * percent) / 100;
  tft.fillRoundRect(35, 212, 250, 7, 3, DARKGREY);
  if (width > 0) tft.fillRoundRect(35, 212, width, 7, 3, CYAN);
  bootProgress = percent;
  if (chirps) startupChirp(chirps);
}

// Plot recent CO2 values, scaling the graph to the visible samples' min/max range.
void sparkline(int x,int y,int w,int h) {
  // Uses real measured CO2 readings; no artificial demo values.
  if(historySize<2) {
    labelCaps("LIVE TREND",x+12,y+10);
    textAt("Waiting...",x+12,y+30,1,GREY);
    return;
  }
  const size_t count=historySize<24?historySize:24;
  uint16_t lo=65535,hi=0;
  for(size_t i=0;i<count;i++) {
    const Sample& sm=history[(historyHead+HISTORY_CAP-count+i)%HISTORY_CAP];
    if(sm.ppm<lo)lo=sm.ppm;
    if(sm.ppm>hi)hi=sm.ppm;
  }
  if(hi==lo)hi=lo+1;
  for(size_t i=1;i<count;i++) {
    const Sample& a=history[(historyHead+HISTORY_CAP-count+i-1)%HISTORY_CAP];
    const Sample& b=history[(historyHead+HISTORY_CAP-count+i)%HISTORY_CAP];
    int x1=x+(int)((i-1)*(w-1)/(count-1));
    int x2=x+(int)(i*(w-1)/(count-1));
    int y1=y+h-1-(int)((a.ppm-lo)*(h-1)/(hi-lo));
    int y2=y+h-1-(int)((b.ppm-lo)*(h-1)/(hi-lo));
    tft.drawLine(x1,y1,x2,y2,CYAN);
  }
  tft.fillCircle(x+w-1,y+h-1-(int)((history[(historyHead+HISTORY_CAP-1)%HISTORY_CAP].ppm-lo)*(h-1)/(hi-lo)),2,GREEN);
}
// Draw the static layout for the live sensor dashboard page.
void drawHome() {
  tft.fillScreen(BG);header("ENVIRONMENT / LIVE");
  panel(10,50,300,100);
  labelCaps("CARBON DIOXIDE",22,61);
  textAt("ppm",119,97,1,GREY);
  tft.drawFastVLine(164,67,68,PANEL2);
  labelCaps("LAST 24 READINGS",179,61);
  panel(10,158,146,61);panel(164,158,146,61);
  labelCaps("TEMPERATURE",21,168);
  labelCaps("HUMIDITY",175,168);
  footer("SWIPE LEFT FOR DEVICE STATUS");
}
// Refresh only live values on the home page to avoid flashing the entire screen.
void updateHome() {
  // Redraw only content regions to avoid unnecessary full-screen flashes.
  tft.fillRect(21,83,135,59,PANEL);
  if(valid()) {
    textAt(String(co2ppm),21,85,4,qualityColor(co2ppm));
    textAt(qualityName(co2ppm),22,128,1,qualityColor(co2ppm));
    textAt("ppm",129,113,1,GREY);
  } else {
    textAt("----",21,85,4,GREY);
    textAt(sensorOK?"WARMING UP":"SENSOR OFFLINE",22,128,1,YELLOW);
  }
  tft.fillRect(174,78,126,61,PANEL);
  sparkline(178,87,116,43);
  tft.fillRect(20,184,130,28,PANEL);
  tft.fillRect(175,184,128,28,PANEL);
  if(valid()) {
    textAt(String(temperatureC,1),21,186,3,TEXT);
    textAt("C",123,201,1,GREY);
    textAt(String(humidityRH,1),175,186,3,TEXT);
    textAt("%",283,201,1,GREY);
  } else {
    textAt("--.-",21,186,3,GREY);
    textAt("--.-",175,186,3,GREY);
  }
  // Quick status chips appear in the reserved lower part of the CO2 card.
  tft.fillRect(175,133,125,13,PANEL);
  textAt(fanOn?"FAN ON":"FAN OFF",177,136,1,fanOn?GREEN:GREY);
  textAt(!soundEnabled?"MUTE":buzzerActive?"ALARM":"SAFE",255,136,1,buzzerActive&&soundEnabled?RED:GREEN);
}
// Draw the static layout for the device uptime page.
void drawClock() {
  tft.fillScreen(BG);header("DEVICE / UPTIME");
  panel(10,55,300,149);
  labelCaps("RUNNING SINCE LAST RESTART",24,73);
  tft.drawFastHLine(24,158,272,PANEL2);
  labelCaps("STATUS",25,174);
  textAt("MONITOR ONLINE",77,174,1,GREEN);
  footer("SWIPE LEFT FOR BLUETOOTH");
}
// Format and refresh the accumulated uptime and monitor on/off status.
void updateClock() {
  uint64_t secs=uptimeMs64/1000ULL;
  unsigned long hours=(unsigned long)(secs/3600ULL);
  unsigned long minutes=(unsigned long)((secs/60ULL)%60ULL);
  unsigned long seconds=(unsigned long)(secs%60ULL);
  char buf[32];
  snprintf(buf,sizeof(buf),"%02lu:%02lu:%02lu",hours,minutes,seconds);
  tft.fillRect(21,103,280,47,PANEL);
  centerAt(String(buf),160,109,4,CYAN);
  tft.fillRect(77,174,220,15,PANEL);
  textAt(systemOn?"MONITOR ONLINE":"MONITOR OFF",77,174,1,systemOn?GREEN:RED);
}
// Draw the static layout for the phone-synchronized local time page.
void drawTimeDate() {
  tft.fillScreen(BG);header("CLOCK / PHILIPPINES");
  panel(10,55,300,149);
  labelCaps("PHILIPPINE STANDARD TIME / UTC+8",23,72);
  tft.drawFastHLine(24,157,272,PANEL2);
  labelCaps("SYNC FROM PHONE OVER BLUETOOTH",25,172);
  footer("SWIPE LEFT FOR WEBSITE");
}
// Show local time/date when synchronized, or instructions when time is unavailable.
void updateTimeDate() {
  time_t now=time(nullptr);
  tft.fillRect(20,99,280,52,PANEL);
  tft.fillRect(20,185,280,16,PANEL);
  if(now<1700000000) {
    centerAt("TIME UNAVAILABLE",160,110,2,YELLOW);
    centerAt("USE THE PHONE CLOCK",160,187,1,GREY);
    return;
  }
  struct tm lt;
  localtime_r(&now,&lt);
  char timeText[24],dateText[36];
  strftime(timeText,sizeof(timeText),"%I:%M:%S %p",&lt);
  strftime(dateText,sizeof(dateText),"%a, %b %d, %Y",&lt);
  centerAt(timeText,160,109,3,TEXT);
  centerAt(dateText,160,187,1,CYAN);
}
// Draw instructions for finding and connecting to the device over BLE.
void drawBluetooth() {
  tft.fillScreen(BG);header("PHONE / BLUETOOTH");
  panel(18,58,284,142);
  centerAt("AIRWATCH BLE",160,79,2,CYAN);
  centerAt("OPEN THE AIRWATCH APP",160,119,1,TEXT);
  centerAt("AND SCAN FOR A DEVICE",160,143,1,TEXT);
  centerAt("LIVE SENSOR DATA STREAMS",160,173,1,GREEN);
  footer("KEEP BLUETOOTH ENABLED ON PHONE");
}
// Render the stored website QR modules as black runs on a white quiet-zone square.
void drawWebsite() {
  tft.fillScreen(BG);
  header("OPEN AIRWATCH WEBSITE");
  const int moduleSize=4;
  const int quietZone=4*moduleSize;
  const int qrSize=33*moduleSize;
  const int outerSize=qrSize+2*quietZone;
  const int qrX=(TFT_WIDTH-outerSize)/2;
  const int qrY=48;
  tft.fillRect(qrX,qrY,outerSize,outerSize,ILI9341_WHITE);
  for(int row=0;row<33;row++) {
    int runStart=-1;
    for(int col=0;col<=33;col++) {
      const bool dark=col<33&&((WEBSITE_QR_ROWS[row]>>(32-col))&1ULL);
      if(dark&&runStart<0)runStart=col;
      if(!dark&&runStart>=0) {
        tft.fillRect(qrX+quietZone+runStart*moduleSize,
                     qrY+quietZone+row*moduleSize,
                     (col-runStart)*moduleSize,moduleSize,ILI9341_BLACK);
        runStart=-1;
      }
    }
  }
  footer("SCAN QR WITH YOUR PHONE");
}
// Dispatch rendering to the active page and mark its static layout as drawn.
void drawPage(){deselectSPI();if(currentPage==PAGE_HOME)drawHome();else if(currentPage==PAGE_CLOCK)drawClock();else if(currentPage==PAGE_BLUETOOTH)drawBluetooth();else if(currentPage==PAGE_TIME)drawTimeDate();else drawWebsite();pageNeedsDraw=false;}
// Wrap the page index in either direction and redraw when the page changes.
void changePage(int direction){int p=((int)currentPage+direction+PAGE_COUNT)%PAGE_COUNT;currentPage=(Page)p;pageNeedsDraw=true;touching=false;}
// Read, calibrate, orient, and constrain raw touchscreen coordinates to the display.
bool readTouch(int&sx,int&sy){digitalWrite(TFT_CS,HIGH);digitalWrite(SD_CS,HIGH);if(!touch.touched()){digitalWrite(TOUCH_CS,HIGH);return false;}TS_Point p=touch.getPoint();digitalWrite(TOUCH_CS,HIGH);int a=TOUCH_SWAP_XY?p.y:p.x,b=TOUCH_SWAP_XY?p.x:p.y;sx=map(a,TOUCH_X_MIN,TOUCH_X_MAX,0,TFT_WIDTH-1);sy=map(b,TOUCH_Y_MIN,TOUCH_Y_MAX,0,TFT_HEIGHT-1);if(TOUCH_INVERT_X)sx=TFT_WIDTH-1-sx;if(TOUCH_INVERT_Y)sy=TFT_HEIGHT-1-sy;sx=constrain(sx,0,TFT_WIDTH-1);sy=constrain(sy,0,TFT_HEIGHT-1);return true;}
// Detect a horizontal swipe after release and change pages if timing/distance qualify.
void checkSwipe(){int x,y;unsigned long now=millis();if(readTouch(x,y)){if(!touching){touching=true;touchStartX=x;touchStartY=y;touchStartMs=now;}touchLastX=x;touchLastY=y;touchLastSeenMs=now;return;}if(touching&&now-touchLastSeenMs>TOUCH_RELEASE_MS){touching=false;int dx=touchLastX-touchStartX,dy=touchLastY-touchStartY;if(touchLastSeenMs-touchStartMs<=SWIPE_MAX_MS&&abs(dx)>=SWIPE_MIN_PX&&abs(dx)>abs(dy)*2)changePage(dx<0?1:-1);}}
// Pause/resume monitoring and update dependent outputs and the screen accordingly.
void drawPausedScreen(){deselectSPI();tft.fillScreen(BG);centerAt("AIRWATCH",160,88,3,CYAN);centerAt("MONITOR PAUSED",160,137,2,GREY);centerAt("PRESS SYSTEM BUTTON OR USE APP",160,191,1,TEXT);}
void setSystem(bool enabled){systemOn=enabled;fanUpdate();ledUpdate();buzzerUpdate();if(!enabled){digitalWrite(BUZZER_PIN,LOW);beepState=false;pauseScreenNeedsDraw=true;}else{pauseScreenNeedsDraw=false;pageNeedsDraw=true;}}
// Debounce the system and mute buttons, then apply their actions on press.
void checkButtons(){unsigned long now=millis();bool state=digitalRead(BUTTON_PIN);if(state!=lastButtonState&&now-lastButtonChange>DEBOUNCE_MS){lastButtonState=state;lastButtonChange=now;if(state==LOW)setSystem(!systemOn);}state=digitalRead(MUTE_PIN);if(state!=lastMuteState&&now-lastMuteChange>DEBOUNCE_MS){lastMuteState=state;lastMuteChange=now;if(state==LOW){soundEnabled=!soundEnabled;if(!soundEnabled){digitalWrite(BUZZER_PIN,LOW);beepState=false;}pageNeedsDraw=true;}}}

// Very simple fixed-shape JSON parsing for POST bodies. No external ArduinoJson dependency.
// Extract a named JSON string or primitive from the limited control-message format.
String getJsonString(const String&body,const char*name){
  String needle=String('"')+name+'"';int i=body.indexOf(needle);
  if(i<0)return "";
  i=body.indexOf(':',i+needle.length());if(i<0)return "";
  i++;while(i<(int)body.length()&&isspace((unsigned char)body[i]))i++;
  if(i>=(int)body.length())return "";
  if(body[i]!='"'){
    int end=i;while(end<(int)body.length()&&body[end]!=','&&body[end]!='}'&&!isspace((unsigned char)body[end]))end++;
    return body.substring(i,end);
  }
  String value="";i++;
  for(;i<(int)body.length();i++){
    char c=body[i];if(c=='"')return value;
    if(c=='\\'){
      if(++i>=(int)body.length())return "";
      c=body[i];
      if(c=='n')c='\n';else if(c=='r')c='\r';else if(c=='t')c='\t';
      else if(c!='"'&&c!='\\'&&c!='/')return "";
    }
    value+=c;
  }
  return "";
}
// Escape a string as valid JSON content, including quotes, slashes, and control bytes.
String jsonQuoted(const String&value){
  String out="\"";
  for(size_t i=0;i<value.length();i++){
    const uint8_t c=(uint8_t)value[i];
    if(c=='"'||c=='\\'){out+='\\';out+=(char)c;}
    else if(c=='\b')out+="\\b";
    else if(c=='\f')out+="\\f";
    else if(c=='\n')out+="\\n";
    else if(c=='\r')out+="\\r";
    else if(c=='\t')out+="\\t";
    else if(c<0x20){
      char escaped[7];
      snprintf(escaped,sizeof(escaped),"\\u%04X",c);
      out+=escaped;
    }else out+=(char)c;
  }
  out+="\"";
  return out;
}
// Serialize current sensor, device, and Wi-Fi state for the BLE status characteristic.
String makeStatusJson(){
  String out="{";
  out+="\"setupRequired\":false";
  out+=",\"valid\":"+String(valid()?"true":"false");
  out+=",\"co2\":"+String(valid()?co2ppm:0);
  out+=",\"temperature\":"+String(valid()?temperatureC:0,1);
  out+=",\"humidity\":"+String(valid()?humidityRH:0,1);
  out+=",\"quality\":\""+String(valid()?qualityName(co2ppm):"WAITING")+"\"";
  out+=",\"displayTheme\":\""+displayTheme+"\"";
  out+=",\"fanOn\":"+String(fanOn?"true":"false");
  out+=",\"fanMode\":\""+String(fanModeName())+"\"";
  out+=",\"muted\":"+String(soundEnabled?"false":"true");
  out+=",\"alarmActive\":"+String(buzzerActive?"true":"false");
  out+=",\"alarmThresholdPPM\":"+String(alarmOnPPM);
  out+=",\"systemOn\":"+String(systemOn?"true":"false");
  out+=",\"uptimeSeconds\":"+String((unsigned long)(uptimeMs64/1000ULL));
  out+=",\"lastReadingUptime\":"+String((unsigned long)latestSampleMillis);
  out+=",\"lastReadingEpoch\":"+String((unsigned long)latestReadingEpoch);
  bool wifiConnected=WiFi.status()==WL_CONNECTED;
  out+=",\"wifi\":{\"connected\":"+String(wifiConnected?"true":"false");
  out+=",\"ssid\":"+jsonQuoted(wifiSSID);
  out+=",\"ip\":"+jsonQuoted(wifiConnected?WiFi.localIP().toString():String(""));
  out+=",\"apSSID\":\"\",\"apIP\":\"\"}}";
  return out;
}
// Accept either no Wi-Fi password, a printable WPA passphrase, or a 64-digit PSK.
bool validWifiPassword(const String&password){
  if(password.length()==0)return true;
  if(password.length()>=8&&password.length()<=63){
    for(size_t i=0;i<password.length();i++){
      if((uint8_t)password[i]<0x20||(uint8_t)password[i]>0x7e)return false;
    }
    return true;
  }
  if(password.length()!=64)return false;
  for(size_t i=0;i<password.length();i++){
    if(!isxdigit((unsigned char)password[i]))return false;
  }
  return true;
}
// Validate a control payload before applying supported monitoring, fan, mute, alarm, theme, time, or Wi-Fi changes.
bool applyControl(const String& body){
  if(body.length()>512)return false;
  String fm=getJsonString(body,"fanMode");
  String mute=getJsonString(body,"muted");
  String nextSystemOn=getJsonString(body,"systemOn");
  String alarmThreshold=getJsonString(body,"alarmOnPPM");
  String theme=getJsonString(body,"displayTheme");
  String unixTime=getJsonString(body,"unixTime");
  String nextWifiSSID=getJsonString(body,"wifiSSID");
  String nextWifiPassword=getJsonString(body,"wifiPassword");
  const bool hasFan=body.indexOf("\"fanMode\"")>=0;
  const bool hasMute=body.indexOf("\"muted\"")>=0;
  const bool hasSystemOn=body.indexOf("\"systemOn\"")>=0;
  const bool hasAlarmThreshold=body.indexOf("\"alarmOnPPM\"")>=0;
  const bool hasTheme=body.indexOf("\"displayTheme\"")>=0;
  const bool hasTime=body.indexOf("\"unixTime\"")>=0;
  const bool hasWifiSSID=body.indexOf("\"wifiSSID\"")>=0;
  const bool hasWifiPassword=body.indexOf("\"wifiPassword\"")>=0;
  const bool hasWifi=hasWifiSSID&&hasWifiPassword;
  if(!hasFan&&!hasMute&&!hasSystemOn&&!hasAlarmThreshold&&!hasTheme&&!hasTime&&!hasWifi)return false;
  if(hasWifiSSID!=hasWifiPassword)return false;
  if(hasFan&&fm!="auto"&&fm!="on"&&fm!="off")return false;
  if(hasMute&&mute!="true"&&mute!="false")return false;
  if(hasSystemOn&&nextSystemOn!="true"&&nextSystemOn!="false")return false;
  unsigned long nextAlarmThreshold=0;
  if(hasAlarmThreshold){
    if(alarmThreshold.length()==0)return false;
    for(size_t i=0;i<alarmThreshold.length();i++){
      if(!isdigit((unsigned char)alarmThreshold[i]))return false;
    }
    char* end=nullptr;
    nextAlarmThreshold=strtoul(alarmThreshold.c_str(),&end,10);
    if(*end!='\0'||nextAlarmThreshold<ALARM_MIN_ON_PPM||nextAlarmThreshold>ALARM_MAX_ON_PPM)return false;
  }
  if(hasTheme&&theme!="light"&&theme!="dark")return false;
  if(hasWifi&&(nextWifiSSID.length()==0||nextWifiSSID.length()>32||!validWifiPassword(nextWifiPassword)))return false;
  uint64_t epoch=0;
  if(hasTime){
    if(unixTime.length()==0)return false;
    for(size_t i=0;i<unixTime.length();i++)if(!isdigit((unsigned char)unixTime[i]))return false;
    epoch=strtoull(unixTime.c_str(),nullptr,10);
    if(epoch<1700000000ULL||epoch>4102444800ULL)return false;
    struct timeval now={};
    now.tv_sec=(time_t)epoch;
    if(settimeofday(&now,nullptr)!=0)return false;
  }
  if(fm=="auto")fanMode=FAN_AUTO;
  else if(fm=="on")fanMode=FAN_FORCE_ON;
  else if(fm=="off")fanMode=FAN_FORCE_OFF;
  if(mute=="true")soundEnabled=false;
  else if(mute=="false")soundEnabled=true;
  if(hasAlarmThreshold){
    const uint16_t nextAlarmOnPPM=(uint16_t)nextAlarmThreshold;
    if(prefs.putUShort("alarm_on_ppm",nextAlarmOnPPM)!=sizeof(nextAlarmOnPPM)){
      Serial.println("[ALARM] Could not save alarm threshold");
      return false;
    }
    alarmOnPPM=nextAlarmOnPPM;
    alarmOffPPM=alarmOnPPM-ALARM_HYSTERESIS_PPM;
    buzzerUpdate();
  }
  if(hasTheme){
    applyDisplayTheme(theme);
    prefs.putString("theme",displayTheme);
  }
  if(hasWifi){
    wifiSSID=nextWifiSSID;
    wifiPassword=nextWifiPassword;
    prefs.putString("wifi_ssid",wifiSSID);
    prefs.putString("wifi_password",wifiPassword);
    wifiConnectRequested=true;
    wifiReconnectAt=0;
  }
  if(hasSystemOn){
    const bool nextEnabled=nextSystemOn=="true";
    if(systemOn!=nextEnabled)setSystem(nextEnabled);
  }
  fanUpdate();
  if(!soundEnabled){digitalWrite(BUZZER_PIN,LOW);beepState=false;}
  pageNeedsDraw=true;
  return true;
}
void updateBLEStatus();
// Validate and assemble ordered C: BLE fragments into one bounded control JSON body.
bool collectControlFragment(const String&frame,String&complete){
  if(!frame.startsWith("C:"))return false;
  if(frame.length()<9||frame[8]!=':'){
    controlFragmentBuffer="";
    controlFragmentSequence=-1;
    controlFragmentCount=0;
    nextControlFragment=0;
    return true;
  }
  char sequenceText[3]={frame[2],frame[3],0};
  char indexText[3]={frame[4],frame[5],0};
  char countText[3]={frame[6],frame[7],0};
  char* end=nullptr;
  long sequence=strtol(sequenceText,&end,16);
  if(*end!='\0')return true;
  long index=strtol(indexText,&end,16);
  if(*end!='\0')return true;
  long count=strtol(countText,&end,16);
  if(*end!='\0'||count<=0||index>=count){
    controlFragmentBuffer="";
    controlFragmentSequence=-1;
    controlFragmentCount=0;
    nextControlFragment=0;
    return true;
  }
  if(index==0){
    controlFragmentBuffer="";
    controlFragmentSequence=(int)sequence;
    controlFragmentCount=(int)count;
    nextControlFragment=0;
  }
  if(sequence!=controlFragmentSequence||count!=controlFragmentCount||index!=nextControlFragment){
    controlFragmentBuffer="";
    controlFragmentSequence=-1;
    controlFragmentCount=0;
    nextControlFragment=0;
    return true;
  }
  controlFragmentBuffer+=frame.substring(9);
  if(controlFragmentBuffer.length()>512){
    controlFragmentBuffer="";
    controlFragmentSequence=-1;
    controlFragmentCount=0;
    nextControlFragment=0;
    return true;
  }
  nextControlFragment++;
  if(nextControlFragment==controlFragmentCount){
    complete=controlFragmentBuffer;
    controlFragmentBuffer="";
    controlFragmentSequence=-1;
    controlFragmentCount=0;
    nextControlFragment=0;
    return true;
  }
  return true;
}
// Restart BLE advertising after clients connect/disconnect so the device remains discoverable.
class AirWatchBLEServerCallbacks: public BLEServerCallbacks {
  void onConnect(BLEServer* server){bleClientConnected=true;server->startAdvertising();}
  void onDisconnect(BLEServer* server){bleClientConnected=false;server->startAdvertising();}
};
// Receive control writes, reassemble fragments if needed, validate, and publish updated status.
class AirWatchBLEControlCallbacks: public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic* characteristic){
    String body=characteristic->getValue().c_str();
    String complete;
    if(collectControlFragment(body,complete)){
      if(complete.length()==0)return;
      body=complete;
    }
    if(!applyControl(body)){Serial.println("[BLE] Control command rejected or could not be applied");return;}
    updateBLEStatus();
    Serial.println("[BLE] Control command applied");
  }
};
// Store the latest BLE status and notify connected clients in MTU-safe sequenced chunks.
void notifyBLEStatus(const String& json){
  if(!bleStatusCharacteristic)return;
  if(!bleClientConnected){bleStatusCharacteristic->setValue(json.c_str());return;}
  static uint8_t sequence=0;
  const size_t payloadSize=11;
  const size_t chunkCount=(json.length()+payloadSize-1)/payloadSize;
  if(chunkCount==0||chunkCount>255)return;
  const uint8_t currentSequence=sequence++;
  for(size_t index=0;index<chunkCount;index++){
    char header[8];
    snprintf(header,sizeof(header),"%02X%02X%02X:",(unsigned)currentSequence,(unsigned)index,(unsigned)chunkCount);
    String frame="A:";
    frame+=header;
    frame+=json.substring(index*payloadSize,(index+1)*payloadSize);
    bleStatusCharacteristic->setValue(frame.c_str());
    bleStatusCharacteristic->notify();
    delay(10);
  }
  bleStatusCharacteristic->setValue(json.c_str());
}
// Rebuild the current status JSON and send it through the BLE status characteristic.
void updateBLEStatus(){
  if(!bleStatusCharacteristic)return;
  String out=makeStatusJson();
  notifyBLEStatus(out);
}
// Create the BLE service/characteristics, install callbacks, and begin advertising.
void setupBLE(){
  uint64_t mac=ESP.getEfuseMac();
  char suffix[9];snprintf(suffix,sizeof(suffix),"%08lX",(unsigned long)(mac&0xffffffffULL));
  deviceName="AirWatch-"+String(suffix).substring(4);
  BLEDevice::init(deviceName.c_str());
  BLEDevice::setMTU(512);
  bleServer=BLEDevice::createServer();
  bleServer->setCallbacks(new AirWatchBLEServerCallbacks());
  BLEService* service=bleServer->createService("4fafc201-1fb5-459e-8fcc-c5c9c331914b");
  bleStatusCharacteristic=service->createCharacteristic("beb5483e-36e1-4688-b7f5-ea07361b26a8",BLECharacteristic::PROPERTY_READ|BLECharacteristic::PROPERTY_NOTIFY);
  bleStatusCharacteristic->addDescriptor(new BLE2902());
  bleControlCharacteristic=service->createCharacteristic("e6d2c0aa-0a6f-4f42-9f6d-4a3b7b4a1002",BLECharacteristic::PROPERTY_WRITE);
  bleControlCharacteristic->setCallbacks(new AirWatchBLEControlCallbacks());
  service->start();
  BLEAdvertising* advertising=BLEDevice::getAdvertising();
  advertising->addServiceUUID("4fafc201-1fb5-459e-8fcc-c5c9c331914b");
  advertising->setScanResponse(true);
  advertising->setMinPreferred(0x06);
  advertising->setMinPreferred(0x12);
  BLEDevice::startAdvertising();
  updateBLEStatus();
  Serial.println("[BLE] Advertising as "+deviceName);
}
// Load saved theme/alarm/Wi-Fi preferences and start a station connection when configured.
void initPreferences(){
  prefs.begin("airwatch",false);
  applyDisplayTheme(prefs.getString("theme","dark"));
  alarmOnPPM=prefs.getUShort("alarm_on_ppm",2000);
  if(alarmOnPPM<ALARM_MIN_ON_PPM||alarmOnPPM>ALARM_MAX_ON_PPM)alarmOnPPM=2000;
  alarmOffPPM=alarmOnPPM-ALARM_HYSTERESIS_PPM;
  wifiSSID=prefs.getString("wifi_ssid","");
  wifiPassword=prefs.getString("wifi_password","");
  if(wifiSSID.length()>0){
    WiFi.mode(WIFI_STA);
    WiFi.setAutoReconnect(true);
    WiFi.begin(wifiSSID.c_str(),wifiPassword.c_str());
    wifiReconnectAt=millis()+20000UL;
  }
}
// Handle requested/retry Wi-Fi connections and request NTP once connectivity is available.
void serviceWiFi(){
  if(wifiSSID.length()==0)return;
  if(wifiConnectRequested){
    wifiConnectRequested=false;
    WiFi.disconnect(false,false);
    WiFi.mode(WIFI_STA);
    WiFi.setAutoReconnect(true);
    WiFi.begin(wifiSSID.c_str(),wifiPassword.c_str());
    wifiReconnectAt=millis()+20000UL;
    return;
  }
  if(WiFi.status()!=WL_CONNECTED&&(int32_t)(millis()-wifiReconnectAt)>=0){
    WiFi.begin(wifiSSID.c_str(),wifiPassword.c_str());
    wifiReconnectAt=millis()+20000UL;
  }
  if(WiFi.status()==WL_CONNECTED&&!ntpSyncRequested){
    configTime(0,0,"pool.ntp.org","time.nist.gov");
    ntpSyncRequested=true;
    Serial.println("[TIME] NTP sync requested");
  }
}
// Report whether both cloud endpoint and device token were supplied at build time.
bool cloudUploadConfigured(){
  return strlen(AIRWATCH_CLOUD_API_URL)>0&&strlen(AIRWATCH_DEVICE_TOKEN)>0;
}
// POST a valid, timestamped sensor record to the configured HTTPS cloud endpoint.
void uploadCloudReading(){
  if(!cloudUploadConfigured()||WiFi.status()!=WL_CONNECTED||!systemOn||!valid())return;
  const uint32_t now=millis();
  if(now-lastCloudUploadAt<30000UL||latestReadingEpoch<1700000000UL)return;
  lastCloudUploadAt=now;
  time_t sampleEpoch=(time_t)latestReadingEpoch;
  struct tm utc={};
  if(!gmtime_r(&sampleEpoch,&utc))return;
  char observedAt[25];
  if(strftime(observedAt,sizeof(observedAt),"%Y-%m-%dT%H:%M:%SZ",&utc)==0)return;
  String endpoint=AIRWATCH_CLOUD_API_URL;
  while(endpoint.endsWith("/"))endpoint.remove(endpoint.length()-1);
  endpoint+="/api/readings";
  String clientRecordId="[\""+deviceName+"\","+String((unsigned long)latestReadingEpoch)+","+String((unsigned long)latestSampleMillis)+"]";
  String payload="{";
  payload+="\"device_id\":"+jsonQuoted(deviceName);
  payload+=",\"client_record_id\":"+jsonQuoted(clientRecordId);
  payload+=",\"session_id\":null";
  payload+=",\"observed_at\":"+jsonQuoted(String(observedAt));
  payload+=",\"valid\":true";
  payload+=",\"co2\":"+String(co2ppm);
  payload+=",\"temperature\":"+String(temperatureC,1);
  payload+=",\"humidity\":"+String(humidityRH,1);
  payload+=",\"quality\":"+jsonQuoted(qualityName(co2ppm));
  payload+=",\"display_theme\":"+jsonQuoted(displayTheme);
  payload+=",\"fan_on\":"+String(fanOn?"true":"false");
  payload+=",\"fan_mode\":"+jsonQuoted(fanModeName());
  payload+=",\"muted\":"+String(soundEnabled?"false":"true");
  payload+=",\"alarm_active\":"+String(buzzerActive?"true":"false");
  payload+=",\"system_on\":"+String(systemOn?"true":"false");
  payload+=",\"uptime_seconds\":"+String((unsigned long)(uptimeMs64/1000ULL));
  payload+=",\"last_reading_uptime\":"+String((unsigned long)latestSampleMillis);
  payload+=",\"last_reading_epoch\":"+String((unsigned long)latestReadingEpoch)+"}";

  esp_http_client_config_t config={};
  config.url=endpoint.c_str();
  config.method=HTTP_METHOD_POST;
  config.timeout_ms=7000;
#if CONFIG_MBEDTLS_CERTIFICATE_BUNDLE
  config.crt_bundle_attach=esp_crt_bundle_attach;
#else
  Serial.println("[CLOUD] HTTPS root certificate bundle is disabled; upload skipped");
  return;
#endif
  esp_http_client_handle_t client=esp_http_client_init(&config);
  if(!client){
    Serial.println("[CLOUD] Could not initialize HTTPS client");
    return;
  }
  esp_http_client_set_header(client,"Content-Type","application/json");
  esp_http_client_set_header(client,"X-AirWatch-Device-Token",AIRWATCH_DEVICE_TOKEN);
  esp_http_client_set_post_field(client,payload.c_str(),payload.length());
  esp_err_t result=esp_http_client_perform(client);
  int statusCode=esp_http_client_get_status_code(client);
  if(result==ESP_OK&&statusCode>=200&&statusCode<300){
    Serial.printf("[CLOUD] Reading uploaded (HTTP %d)\n",statusCode);
  }else{
    Serial.printf("[CLOUD] Reading upload failed (HTTP %d, error %s)\n",statusCode,esp_err_to_name(result));
  }
  esp_http_client_cleanup(client);
}

// Configure serial/timezone, GPIOs, buses, display, touch, sensor, preferences, and BLE.
void setup() {
  // Start diagnostics, configure Philippine local time, and initialize uptime tracking.
  Serial.begin(115200);
  setenv("TZ","PHT-8",1);
  tzset();
  applyDisplayTheme("dark");
  delay(300);
  previousMillis32 = millis();

  // Set outputs to a safe low state and enable pull-ups for the physical buttons.
  pinMode(FAN_PIN, OUTPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(FAN_PIN, LOW);
  digitalWrite(BUZZER_PIN, LOW);
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  pinMode(MUTE_PIN, INPUT_PULLUP);

  // Hold the physical mute button while powering on for a silent boot.
  startupSoundAllowed = (digitalRead(MUTE_PIN) != LOW);

  // Prepare shared SPI chip-selects and initialize the display in landscape orientation.
  pinMode(TFT_CS, OUTPUT);
  pinMode(TOUCH_CS, OUTPUT);
  pinMode(SD_CS, OUTPUT);
  deselectSPI();
  SPI.begin(SPI_SCK, SPI_MISO, SPI_MOSI);

  tft.begin();
  tft.setRotation(1);  // Landscape: 320 x 240
  startup();
  startupProgress(12, "DISPLAY READY", 1);

  // Initialize touch input, then the single-pixel status indicator.
  touch.begin();
  startupProgress(28, "TOUCH READY");

  pixels.begin();
  pixels.setBrightness(80);
  pixels.clear();
  pixels.show();
  startupProgress(43, "STATUS LIGHT READY", 1);

  // Start I2C and the SCD41 periodic measurement cycle.
  Wire.begin(PIN_SDA, PIN_SCL);
  Wire.setClock(100000);
  startupProgress(57, "SENSOR BUS READY");
  scd4x.begin(Wire, SCD41_I2C_ADDR_62);
  scd4x.stopPeriodicMeasurement();
  delay(500);
  sensorOK = (scd4x.startPeriodicMeasurement() == 0);
  Serial.println(sensorOK ? "[SENSOR] READY" : "[SENSOR] START FAILED");
  startupProgress(75, sensorOK ? "SCD41 ONLINE" : "CHECK SCD41 WIRING", sensorOK ? 1 : 0);

  // Load saved settings, expose BLE controls/status, and finish the startup display.
  startupProgress(87, "BLUETOOTH READY");

  initPreferences();
  setupBLE();
  startupProgress(100, "AIRWATCH READY", 2);
  delay(220);
  digitalWrite(BUZZER_PIN, LOW);
  pageNeedsDraw = true;
  Serial.println("[SYSTEM] AirWatch BLE and Wi-Fi firmware ready");
}

// Periodic timer for refreshing the BLE status characteristic.
uint32_t lastBLEStatusUpdate=0;

// Service non-blocking device tasks repeatedly while the ESP32 is running.
void loop(){
  uint32_t now=millis();
  // Accumulate elapsed time using unsigned subtraction so millis() rollover is safe.
  uptimeMs64+=(uint32_t)(now-previousMillis32);previousMillis32=now;
  // Keep networking and physical controls responsive during normal operation.
  serviceWiFi();
  checkButtons();
  if(!systemOn&&pauseScreenNeedsDraw){drawPausedScreen();pauseScreenNeedsDraw=false;}
  if(systemOn){
    // Handle gestures, poll the sensor every two seconds, and refresh the active screen.
    checkSwipe();
    if(now-lastSensorPoll>=2000UL){lastSensorPoll=now;readSensor();}
    if(pageNeedsDraw)drawPage();
    if(now-lastDisplayUpdate>=1000UL){
      lastDisplayUpdate=now;
      if(currentPage==PAGE_HOME)updateHome();else if(currentPage==PAGE_CLOCK)updateClock();else if(currentPage==PAGE_TIME)updateTimeDate();
    }
  }
  // Cloud/BLE reporting and alarm timing continue independently of the visible page.
  uploadCloudReading();
  if(now-lastBLEStatusUpdate>=2000UL){lastBLEStatusUpdate=now;updateBLEStatus();}
  // Short delay yields CPU time while keeping input and alarm response fast.
  handleBuzzer();delay(2);
}
