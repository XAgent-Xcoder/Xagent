"use strict";
(() => {
  var __create = Object.create;
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getProtoOf = Object.getPrototypeOf, __hasOwnProp = Object.prototype.hasOwnProperty;
  var __commonJS = (cb, mod) => function() {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from == "object" || typeof from == "function")
      for (let key of __getOwnPropNames(from))
        !__hasOwnProp.call(to, key) && key !== except && __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    return to;
  };
  var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
    // If the importer is in node compatibility mode or this is not an ESM
    // file that has been converted to a CommonJS file using a Babel-
    // compatible transform (i.e. "__esModule" has not been set), then set
    // "default" to the CommonJS "module.exports" for node compatibility.
    isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: !0 }) : target,
    mod
  ));

  // node_modules/qrcode/lib/can-promise.js
  var require_can_promise = __commonJS({
    "node_modules/qrcode/lib/can-promise.js"(exports, module) {
      module.exports = function() {
        return typeof Promise == "function" && Promise.prototype && Promise.prototype.then;
      };
    }
  });

  // node_modules/qrcode/lib/core/utils.js
  var require_utils = __commonJS({
    "node_modules/qrcode/lib/core/utils.js"(exports) {
      var toSJISFunction, CODEWORDS_COUNT = [
        0,
        // Not used
        26,
        44,
        70,
        100,
        134,
        172,
        196,
        242,
        292,
        346,
        404,
        466,
        532,
        581,
        655,
        733,
        815,
        901,
        991,
        1085,
        1156,
        1258,
        1364,
        1474,
        1588,
        1706,
        1828,
        1921,
        2051,
        2185,
        2323,
        2465,
        2611,
        2761,
        2876,
        3034,
        3196,
        3362,
        3532,
        3706
      ];
      exports.getSymbolSize = function(version) {
        if (!version) throw new Error('"version" cannot be null or undefined');
        if (version < 1 || version > 40) throw new Error('"version" should be in range from 1 to 40');
        return version * 4 + 17;
      };
      exports.getSymbolTotalCodewords = function(version) {
        return CODEWORDS_COUNT[version];
      };
      exports.getBCHDigit = function(data) {
        let digit = 0;
        for (; data !== 0; )
          digit++, data >>>= 1;
        return digit;
      };
      exports.setToSJISFunction = function(f) {
        if (typeof f != "function")
          throw new Error('"toSJISFunc" is not a valid function.');
        toSJISFunction = f;
      };
      exports.isKanjiModeEnabled = function() {
        return typeof toSJISFunction < "u";
      };
      exports.toSJIS = function(kanji) {
        return toSJISFunction(kanji);
      };
    }
  });

  // node_modules/qrcode/lib/core/error-correction-level.js
  var require_error_correction_level = __commonJS({
    "node_modules/qrcode/lib/core/error-correction-level.js"(exports) {
      exports.L = { bit: 1 };
      exports.M = { bit: 0 };
      exports.Q = { bit: 3 };
      exports.H = { bit: 2 };
      function fromString(string) {
        if (typeof string != "string")
          throw new Error("Param is not a string");
        switch (string.toLowerCase()) {
          case "l":
          case "low":
            return exports.L;
          case "m":
          case "medium":
            return exports.M;
          case "q":
          case "quartile":
            return exports.Q;
          case "h":
          case "high":
            return exports.H;
          default:
            throw new Error("Unknown EC Level: " + string);
        }
      }
      exports.isValid = function(level) {
        return level && typeof level.bit < "u" && level.bit >= 0 && level.bit < 4;
      };
      exports.from = function(value, defaultValue) {
        if (exports.isValid(value))
          return value;
        try {
          return fromString(value);
        } catch {
          return defaultValue;
        }
      };
    }
  });

  // node_modules/qrcode/lib/core/bit-buffer.js
  var require_bit_buffer = __commonJS({
    "node_modules/qrcode/lib/core/bit-buffer.js"(exports, module) {
      function BitBuffer() {
        this.buffer = [], this.length = 0;
      }
      BitBuffer.prototype = {
        get: function(index) {
          let bufIndex = Math.floor(index / 8);
          return (this.buffer[bufIndex] >>> 7 - index % 8 & 1) === 1;
        },
        put: function(num, length) {
          for (let i = 0; i < length; i++)
            this.putBit((num >>> length - i - 1 & 1) === 1);
        },
        getLengthInBits: function() {
          return this.length;
        },
        putBit: function(bit) {
          let bufIndex = Math.floor(this.length / 8);
          this.buffer.length <= bufIndex && this.buffer.push(0), bit && (this.buffer[bufIndex] |= 128 >>> this.length % 8), this.length++;
        }
      };
      module.exports = BitBuffer;
    }
  });

  // node_modules/qrcode/lib/core/bit-matrix.js
  var require_bit_matrix = __commonJS({
    "node_modules/qrcode/lib/core/bit-matrix.js"(exports, module) {
      function BitMatrix(size) {
        if (!size || size < 1)
          throw new Error("BitMatrix size must be defined and greater than 0");
        this.size = size, this.data = new Uint8Array(size * size), this.reservedBit = new Uint8Array(size * size);
      }
      BitMatrix.prototype.set = function(row, col, value, reserved) {
        let index = row * this.size + col;
        this.data[index] = value, reserved && (this.reservedBit[index] = !0);
      };
      BitMatrix.prototype.get = function(row, col) {
        return this.data[row * this.size + col];
      };
      BitMatrix.prototype.xor = function(row, col, value) {
        this.data[row * this.size + col] ^= value;
      };
      BitMatrix.prototype.isReserved = function(row, col) {
        return this.reservedBit[row * this.size + col];
      };
      module.exports = BitMatrix;
    }
  });

  // node_modules/qrcode/lib/core/alignment-pattern.js
  var require_alignment_pattern = __commonJS({
    "node_modules/qrcode/lib/core/alignment-pattern.js"(exports) {
      var getSymbolSize = require_utils().getSymbolSize;
      exports.getRowColCoords = function(version) {
        if (version === 1) return [];
        let posCount = Math.floor(version / 7) + 2, size = getSymbolSize(version), intervals = size === 145 ? 26 : Math.ceil((size - 13) / (2 * posCount - 2)) * 2, positions = [size - 7];
        for (let i = 1; i < posCount - 1; i++)
          positions[i] = positions[i - 1] - intervals;
        return positions.push(6), positions.reverse();
      };
      exports.getPositions = function(version) {
        let coords = [], pos = exports.getRowColCoords(version), posLength = pos.length;
        for (let i = 0; i < posLength; i++)
          for (let j = 0; j < posLength; j++)
            i === 0 && j === 0 || // top-left
            i === 0 && j === posLength - 1 || // bottom-left
            i === posLength - 1 && j === 0 || coords.push([pos[i], pos[j]]);
        return coords;
      };
    }
  });

  // node_modules/qrcode/lib/core/finder-pattern.js
  var require_finder_pattern = __commonJS({
    "node_modules/qrcode/lib/core/finder-pattern.js"(exports) {
      var getSymbolSize = require_utils().getSymbolSize, FINDER_PATTERN_SIZE = 7;
      exports.getPositions = function(version) {
        let size = getSymbolSize(version);
        return [
          // top-left
          [0, 0],
          // top-right
          [size - FINDER_PATTERN_SIZE, 0],
          // bottom-left
          [0, size - FINDER_PATTERN_SIZE]
        ];
      };
    }
  });

  // node_modules/qrcode/lib/core/mask-pattern.js
  var require_mask_pattern = __commonJS({
    "node_modules/qrcode/lib/core/mask-pattern.js"(exports) {
      exports.Patterns = {
        PATTERN000: 0,
        PATTERN001: 1,
        PATTERN010: 2,
        PATTERN011: 3,
        PATTERN100: 4,
        PATTERN101: 5,
        PATTERN110: 6,
        PATTERN111: 7
      };
      var PenaltyScores = {
        N1: 3,
        N2: 3,
        N3: 40,
        N4: 10
      };
      exports.isValid = function(mask) {
        return mask != null && mask !== "" && !isNaN(mask) && mask >= 0 && mask <= 7;
      };
      exports.from = function(value) {
        return exports.isValid(value) ? parseInt(value, 10) : void 0;
      };
      exports.getPenaltyN1 = function(data) {
        let size = data.size, points = 0, sameCountCol = 0, sameCountRow = 0, lastCol = null, lastRow = null;
        for (let row = 0; row < size; row++) {
          sameCountCol = sameCountRow = 0, lastCol = lastRow = null;
          for (let col = 0; col < size; col++) {
            let module2 = data.get(row, col);
            module2 === lastCol ? sameCountCol++ : (sameCountCol >= 5 && (points += PenaltyScores.N1 + (sameCountCol - 5)), lastCol = module2, sameCountCol = 1), module2 = data.get(col, row), module2 === lastRow ? sameCountRow++ : (sameCountRow >= 5 && (points += PenaltyScores.N1 + (sameCountRow - 5)), lastRow = module2, sameCountRow = 1);
          }
          sameCountCol >= 5 && (points += PenaltyScores.N1 + (sameCountCol - 5)), sameCountRow >= 5 && (points += PenaltyScores.N1 + (sameCountRow - 5));
        }
        return points;
      };
      exports.getPenaltyN2 = function(data) {
        let size = data.size, points = 0;
        for (let row = 0; row < size - 1; row++)
          for (let col = 0; col < size - 1; col++) {
            let last = data.get(row, col) + data.get(row, col + 1) + data.get(row + 1, col) + data.get(row + 1, col + 1);
            (last === 4 || last === 0) && points++;
          }
        return points * PenaltyScores.N2;
      };
      exports.getPenaltyN3 = function(data) {
        let size = data.size, points = 0, bitsCol = 0, bitsRow = 0;
        for (let row = 0; row < size; row++) {
          bitsCol = bitsRow = 0;
          for (let col = 0; col < size; col++)
            bitsCol = bitsCol << 1 & 2047 | data.get(row, col), col >= 10 && (bitsCol === 1488 || bitsCol === 93) && points++, bitsRow = bitsRow << 1 & 2047 | data.get(col, row), col >= 10 && (bitsRow === 1488 || bitsRow === 93) && points++;
        }
        return points * PenaltyScores.N3;
      };
      exports.getPenaltyN4 = function(data) {
        let darkCount = 0, modulesCount = data.data.length;
        for (let i = 0; i < modulesCount; i++) darkCount += data.data[i];
        return Math.abs(Math.ceil(darkCount * 100 / modulesCount / 5) - 10) * PenaltyScores.N4;
      };
      function getMaskAt(maskPattern, i, j) {
        switch (maskPattern) {
          case exports.Patterns.PATTERN000:
            return (i + j) % 2 === 0;
          case exports.Patterns.PATTERN001:
            return i % 2 === 0;
          case exports.Patterns.PATTERN010:
            return j % 3 === 0;
          case exports.Patterns.PATTERN011:
            return (i + j) % 3 === 0;
          case exports.Patterns.PATTERN100:
            return (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0;
          case exports.Patterns.PATTERN101:
            return i * j % 2 + i * j % 3 === 0;
          case exports.Patterns.PATTERN110:
            return (i * j % 2 + i * j % 3) % 2 === 0;
          case exports.Patterns.PATTERN111:
            return (i * j % 3 + (i + j) % 2) % 2 === 0;
          default:
            throw new Error("bad maskPattern:" + maskPattern);
        }
      }
      exports.applyMask = function(pattern, data) {
        let size = data.size;
        for (let col = 0; col < size; col++)
          for (let row = 0; row < size; row++)
            data.isReserved(row, col) || data.xor(row, col, getMaskAt(pattern, row, col));
      };
      exports.getBestMask = function(data, setupFormatFunc) {
        let numPatterns = Object.keys(exports.Patterns).length, bestPattern = 0, lowerPenalty = 1 / 0;
        for (let p = 0; p < numPatterns; p++) {
          setupFormatFunc(p), exports.applyMask(p, data);
          let penalty = exports.getPenaltyN1(data) + exports.getPenaltyN2(data) + exports.getPenaltyN3(data) + exports.getPenaltyN4(data);
          exports.applyMask(p, data), penalty < lowerPenalty && (lowerPenalty = penalty, bestPattern = p);
        }
        return bestPattern;
      };
    }
  });

  // node_modules/qrcode/lib/core/error-correction-code.js
  var require_error_correction_code = __commonJS({
    "node_modules/qrcode/lib/core/error-correction-code.js"(exports) {
      var ECLevel = require_error_correction_level(), EC_BLOCKS_TABLE = [
        // L  M  Q  H
        1,
        1,
        1,
        1,
        1,
        1,
        1,
        1,
        1,
        1,
        2,
        2,
        1,
        2,
        2,
        4,
        1,
        2,
        4,
        4,
        2,
        4,
        4,
        4,
        2,
        4,
        6,
        5,
        2,
        4,
        6,
        6,
        2,
        5,
        8,
        8,
        4,
        5,
        8,
        8,
        4,
        5,
        8,
        11,
        4,
        8,
        10,
        11,
        4,
        9,
        12,
        16,
        4,
        9,
        16,
        16,
        6,
        10,
        12,
        18,
        6,
        10,
        17,
        16,
        6,
        11,
        16,
        19,
        6,
        13,
        18,
        21,
        7,
        14,
        21,
        25,
        8,
        16,
        20,
        25,
        8,
        17,
        23,
        25,
        9,
        17,
        23,
        34,
        9,
        18,
        25,
        30,
        10,
        20,
        27,
        32,
        12,
        21,
        29,
        35,
        12,
        23,
        34,
        37,
        12,
        25,
        34,
        40,
        13,
        26,
        35,
        42,
        14,
        28,
        38,
        45,
        15,
        29,
        40,
        48,
        16,
        31,
        43,
        51,
        17,
        33,
        45,
        54,
        18,
        35,
        48,
        57,
        19,
        37,
        51,
        60,
        19,
        38,
        53,
        63,
        20,
        40,
        56,
        66,
        21,
        43,
        59,
        70,
        22,
        45,
        62,
        74,
        24,
        47,
        65,
        77,
        25,
        49,
        68,
        81
      ], EC_CODEWORDS_TABLE = [
        // L  M  Q  H
        7,
        10,
        13,
        17,
        10,
        16,
        22,
        28,
        15,
        26,
        36,
        44,
        20,
        36,
        52,
        64,
        26,
        48,
        72,
        88,
        36,
        64,
        96,
        112,
        40,
        72,
        108,
        130,
        48,
        88,
        132,
        156,
        60,
        110,
        160,
        192,
        72,
        130,
        192,
        224,
        80,
        150,
        224,
        264,
        96,
        176,
        260,
        308,
        104,
        198,
        288,
        352,
        120,
        216,
        320,
        384,
        132,
        240,
        360,
        432,
        144,
        280,
        408,
        480,
        168,
        308,
        448,
        532,
        180,
        338,
        504,
        588,
        196,
        364,
        546,
        650,
        224,
        416,
        600,
        700,
        224,
        442,
        644,
        750,
        252,
        476,
        690,
        816,
        270,
        504,
        750,
        900,
        300,
        560,
        810,
        960,
        312,
        588,
        870,
        1050,
        336,
        644,
        952,
        1110,
        360,
        700,
        1020,
        1200,
        390,
        728,
        1050,
        1260,
        420,
        784,
        1140,
        1350,
        450,
        812,
        1200,
        1440,
        480,
        868,
        1290,
        1530,
        510,
        924,
        1350,
        1620,
        540,
        980,
        1440,
        1710,
        570,
        1036,
        1530,
        1800,
        570,
        1064,
        1590,
        1890,
        600,
        1120,
        1680,
        1980,
        630,
        1204,
        1770,
        2100,
        660,
        1260,
        1860,
        2220,
        720,
        1316,
        1950,
        2310,
        750,
        1372,
        2040,
        2430
      ];
      exports.getBlocksCount = function(version, errorCorrectionLevel) {
        switch (errorCorrectionLevel) {
          case ECLevel.L:
            return EC_BLOCKS_TABLE[(version - 1) * 4 + 0];
          case ECLevel.M:
            return EC_BLOCKS_TABLE[(version - 1) * 4 + 1];
          case ECLevel.Q:
            return EC_BLOCKS_TABLE[(version - 1) * 4 + 2];
          case ECLevel.H:
            return EC_BLOCKS_TABLE[(version - 1) * 4 + 3];
          default:
            return;
        }
      };
      exports.getTotalCodewordsCount = function(version, errorCorrectionLevel) {
        switch (errorCorrectionLevel) {
          case ECLevel.L:
            return EC_CODEWORDS_TABLE[(version - 1) * 4 + 0];
          case ECLevel.M:
            return EC_CODEWORDS_TABLE[(version - 1) * 4 + 1];
          case ECLevel.Q:
            return EC_CODEWORDS_TABLE[(version - 1) * 4 + 2];
          case ECLevel.H:
            return EC_CODEWORDS_TABLE[(version - 1) * 4 + 3];
          default:
            return;
        }
      };
    }
  });

  // node_modules/qrcode/lib/core/galois-field.js
  var require_galois_field = __commonJS({
    "node_modules/qrcode/lib/core/galois-field.js"(exports) {
      var EXP_TABLE = new Uint8Array(512), LOG_TABLE = new Uint8Array(256);
      (function() {
        let x = 1;
        for (let i = 0; i < 255; i++)
          EXP_TABLE[i] = x, LOG_TABLE[x] = i, x <<= 1, x & 256 && (x ^= 285);
        for (let i = 255; i < 512; i++)
          EXP_TABLE[i] = EXP_TABLE[i - 255];
      })();
      exports.log = function(n) {
        if (n < 1) throw new Error("log(" + n + ")");
        return LOG_TABLE[n];
      };
      exports.exp = function(n) {
        return EXP_TABLE[n];
      };
      exports.mul = function(x, y) {
        return x === 0 || y === 0 ? 0 : EXP_TABLE[LOG_TABLE[x] + LOG_TABLE[y]];
      };
    }
  });

  // node_modules/qrcode/lib/core/polynomial.js
  var require_polynomial = __commonJS({
    "node_modules/qrcode/lib/core/polynomial.js"(exports) {
      var GF = require_galois_field();
      exports.mul = function(p1, p2) {
        let coeff = new Uint8Array(p1.length + p2.length - 1);
        for (let i = 0; i < p1.length; i++)
          for (let j = 0; j < p2.length; j++)
            coeff[i + j] ^= GF.mul(p1[i], p2[j]);
        return coeff;
      };
      exports.mod = function(divident, divisor) {
        let result = new Uint8Array(divident);
        for (; result.length - divisor.length >= 0; ) {
          let coeff = result[0];
          for (let i = 0; i < divisor.length; i++)
            result[i] ^= GF.mul(divisor[i], coeff);
          let offset = 0;
          for (; offset < result.length && result[offset] === 0; ) offset++;
          result = result.slice(offset);
        }
        return result;
      };
      exports.generateECPolynomial = function(degree) {
        let poly = new Uint8Array([1]);
        for (let i = 0; i < degree; i++)
          poly = exports.mul(poly, new Uint8Array([1, GF.exp(i)]));
        return poly;
      };
    }
  });

  // node_modules/qrcode/lib/core/reed-solomon-encoder.js
  var require_reed_solomon_encoder = __commonJS({
    "node_modules/qrcode/lib/core/reed-solomon-encoder.js"(exports, module) {
      var Polynomial = require_polynomial();
      function ReedSolomonEncoder(degree) {
        this.genPoly = void 0, this.degree = degree, this.degree && this.initialize(this.degree);
      }
      ReedSolomonEncoder.prototype.initialize = function(degree) {
        this.degree = degree, this.genPoly = Polynomial.generateECPolynomial(this.degree);
      };
      ReedSolomonEncoder.prototype.encode = function(data) {
        if (!this.genPoly)
          throw new Error("Encoder not initialized");
        let paddedData = new Uint8Array(data.length + this.degree);
        paddedData.set(data);
        let remainder = Polynomial.mod(paddedData, this.genPoly), start = this.degree - remainder.length;
        if (start > 0) {
          let buff = new Uint8Array(this.degree);
          return buff.set(remainder, start), buff;
        }
        return remainder;
      };
      module.exports = ReedSolomonEncoder;
    }
  });

  // node_modules/qrcode/lib/core/version-check.js
  var require_version_check = __commonJS({
    "node_modules/qrcode/lib/core/version-check.js"(exports) {
      exports.isValid = function(version) {
        return !isNaN(version) && version >= 1 && version <= 40;
      };
    }
  });

  // node_modules/qrcode/lib/core/regex.js
  var require_regex = __commonJS({
    "node_modules/qrcode/lib/core/regex.js"(exports) {
      var numeric = "[0-9]+", alphanumeric = "[A-Z $%*+\\-./:]+", kanji = "(?:[u3000-u303F]|[u3040-u309F]|[u30A0-u30FF]|[uFF00-uFFEF]|[u4E00-u9FAF]|[u2605-u2606]|[u2190-u2195]|u203B|[u2010u2015u2018u2019u2025u2026u201Cu201Du2225u2260]|[u0391-u0451]|[u00A7u00A8u00B1u00B4u00D7u00F7])+";
      kanji = kanji.replace(/u/g, "\\u");
      var byte = "(?:(?![A-Z0-9 $%*+\\-./:]|" + kanji + `)(?:.|[\r
]))+`;
      exports.KANJI = new RegExp(kanji, "g");
      exports.BYTE_KANJI = new RegExp("[^A-Z0-9 $%*+\\-./:]+", "g");
      exports.BYTE = new RegExp(byte, "g");
      exports.NUMERIC = new RegExp(numeric, "g");
      exports.ALPHANUMERIC = new RegExp(alphanumeric, "g");
      var TEST_KANJI = new RegExp("^" + kanji + "$"), TEST_NUMERIC = new RegExp("^" + numeric + "$"), TEST_ALPHANUMERIC = new RegExp("^[A-Z0-9 $%*+\\-./:]+$");
      exports.testKanji = function(str) {
        return TEST_KANJI.test(str);
      };
      exports.testNumeric = function(str) {
        return TEST_NUMERIC.test(str);
      };
      exports.testAlphanumeric = function(str) {
        return TEST_ALPHANUMERIC.test(str);
      };
    }
  });

  // node_modules/qrcode/lib/core/mode.js
  var require_mode = __commonJS({
    "node_modules/qrcode/lib/core/mode.js"(exports) {
      var VersionCheck = require_version_check(), Regex = require_regex();
      exports.NUMERIC = {
        id: "Numeric",
        bit: 1,
        ccBits: [10, 12, 14]
      };
      exports.ALPHANUMERIC = {
        id: "Alphanumeric",
        bit: 2,
        ccBits: [9, 11, 13]
      };
      exports.BYTE = {
        id: "Byte",
        bit: 4,
        ccBits: [8, 16, 16]
      };
      exports.KANJI = {
        id: "Kanji",
        bit: 8,
        ccBits: [8, 10, 12]
      };
      exports.MIXED = {
        bit: -1
      };
      exports.getCharCountIndicator = function(mode, version) {
        if (!mode.ccBits) throw new Error("Invalid mode: " + mode);
        if (!VersionCheck.isValid(version))
          throw new Error("Invalid version: " + version);
        return version >= 1 && version < 10 ? mode.ccBits[0] : version < 27 ? mode.ccBits[1] : mode.ccBits[2];
      };
      exports.getBestModeForData = function(dataStr) {
        return Regex.testNumeric(dataStr) ? exports.NUMERIC : Regex.testAlphanumeric(dataStr) ? exports.ALPHANUMERIC : Regex.testKanji(dataStr) ? exports.KANJI : exports.BYTE;
      };
      exports.toString = function(mode) {
        if (mode && mode.id) return mode.id;
        throw new Error("Invalid mode");
      };
      exports.isValid = function(mode) {
        return mode && mode.bit && mode.ccBits;
      };
      function fromString(string) {
        if (typeof string != "string")
          throw new Error("Param is not a string");
        switch (string.toLowerCase()) {
          case "numeric":
            return exports.NUMERIC;
          case "alphanumeric":
            return exports.ALPHANUMERIC;
          case "kanji":
            return exports.KANJI;
          case "byte":
            return exports.BYTE;
          default:
            throw new Error("Unknown mode: " + string);
        }
      }
      exports.from = function(value, defaultValue) {
        if (exports.isValid(value))
          return value;
        try {
          return fromString(value);
        } catch {
          return defaultValue;
        }
      };
    }
  });

  // node_modules/qrcode/lib/core/version.js
  var require_version = __commonJS({
    "node_modules/qrcode/lib/core/version.js"(exports) {
      var Utils = require_utils(), ECCode = require_error_correction_code(), ECLevel = require_error_correction_level(), Mode = require_mode(), VersionCheck = require_version_check(), G18 = 7973, G18_BCH = Utils.getBCHDigit(G18);
      function getBestVersionForDataLength(mode, length, errorCorrectionLevel) {
        for (let currentVersion = 1; currentVersion <= 40; currentVersion++)
          if (length <= exports.getCapacity(currentVersion, errorCorrectionLevel, mode))
            return currentVersion;
      }
      function getReservedBitsCount(mode, version) {
        return Mode.getCharCountIndicator(mode, version) + 4;
      }
      function getTotalBitsFromDataArray(segments, version) {
        let totalBits = 0;
        return segments.forEach(function(data) {
          let reservedBits = getReservedBitsCount(data.mode, version);
          totalBits += reservedBits + data.getBitsLength();
        }), totalBits;
      }
      function getBestVersionForMixedData(segments, errorCorrectionLevel) {
        for (let currentVersion = 1; currentVersion <= 40; currentVersion++)
          if (getTotalBitsFromDataArray(segments, currentVersion) <= exports.getCapacity(currentVersion, errorCorrectionLevel, Mode.MIXED))
            return currentVersion;
      }
      exports.from = function(value, defaultValue) {
        return VersionCheck.isValid(value) ? parseInt(value, 10) : defaultValue;
      };
      exports.getCapacity = function(version, errorCorrectionLevel, mode) {
        if (!VersionCheck.isValid(version))
          throw new Error("Invalid QR Code version");
        typeof mode > "u" && (mode = Mode.BYTE);
        let totalCodewords = Utils.getSymbolTotalCodewords(version), ecTotalCodewords = ECCode.getTotalCodewordsCount(version, errorCorrectionLevel), dataTotalCodewordsBits = (totalCodewords - ecTotalCodewords) * 8;
        if (mode === Mode.MIXED) return dataTotalCodewordsBits;
        let usableBits = dataTotalCodewordsBits - getReservedBitsCount(mode, version);
        switch (mode) {
          case Mode.NUMERIC:
            return Math.floor(usableBits / 10 * 3);
          case Mode.ALPHANUMERIC:
            return Math.floor(usableBits / 11 * 2);
          case Mode.KANJI:
            return Math.floor(usableBits / 13);
          case Mode.BYTE:
          default:
            return Math.floor(usableBits / 8);
        }
      };
      exports.getBestVersionForData = function(data, errorCorrectionLevel) {
        let seg, ecl = ECLevel.from(errorCorrectionLevel, ECLevel.M);
        if (Array.isArray(data)) {
          if (data.length > 1)
            return getBestVersionForMixedData(data, ecl);
          if (data.length === 0)
            return 1;
          seg = data[0];
        } else
          seg = data;
        return getBestVersionForDataLength(seg.mode, seg.getLength(), ecl);
      };
      exports.getEncodedBits = function(version) {
        if (!VersionCheck.isValid(version) || version < 7)
          throw new Error("Invalid QR Code version");
        let d = version << 12;
        for (; Utils.getBCHDigit(d) - G18_BCH >= 0; )
          d ^= G18 << Utils.getBCHDigit(d) - G18_BCH;
        return version << 12 | d;
      };
    }
  });

  // node_modules/qrcode/lib/core/format-info.js
  var require_format_info = __commonJS({
    "node_modules/qrcode/lib/core/format-info.js"(exports) {
      var Utils = require_utils(), G15 = 1335, G15_MASK = 21522, G15_BCH = Utils.getBCHDigit(G15);
      exports.getEncodedBits = function(errorCorrectionLevel, mask) {
        let data = errorCorrectionLevel.bit << 3 | mask, d = data << 10;
        for (; Utils.getBCHDigit(d) - G15_BCH >= 0; )
          d ^= G15 << Utils.getBCHDigit(d) - G15_BCH;
        return (data << 10 | d) ^ G15_MASK;
      };
    }
  });

  // node_modules/qrcode/lib/core/numeric-data.js
  var require_numeric_data = __commonJS({
    "node_modules/qrcode/lib/core/numeric-data.js"(exports, module) {
      var Mode = require_mode();
      function NumericData(data) {
        this.mode = Mode.NUMERIC, this.data = data.toString();
      }
      NumericData.getBitsLength = function(length) {
        return 10 * Math.floor(length / 3) + (length % 3 ? length % 3 * 3 + 1 : 0);
      };
      NumericData.prototype.getLength = function() {
        return this.data.length;
      };
      NumericData.prototype.getBitsLength = function() {
        return NumericData.getBitsLength(this.data.length);
      };
      NumericData.prototype.write = function(bitBuffer) {
        let i, group, value;
        for (i = 0; i + 3 <= this.data.length; i += 3)
          group = this.data.substr(i, 3), value = parseInt(group, 10), bitBuffer.put(value, 10);
        let remainingNum = this.data.length - i;
        remainingNum > 0 && (group = this.data.substr(i), value = parseInt(group, 10), bitBuffer.put(value, remainingNum * 3 + 1));
      };
      module.exports = NumericData;
    }
  });

  // node_modules/qrcode/lib/core/alphanumeric-data.js
  var require_alphanumeric_data = __commonJS({
    "node_modules/qrcode/lib/core/alphanumeric-data.js"(exports, module) {
      var Mode = require_mode(), ALPHA_NUM_CHARS = [
        "0",
        "1",
        "2",
        "3",
        "4",
        "5",
        "6",
        "7",
        "8",
        "9",
        "A",
        "B",
        "C",
        "D",
        "E",
        "F",
        "G",
        "H",
        "I",
        "J",
        "K",
        "L",
        "M",
        "N",
        "O",
        "P",
        "Q",
        "R",
        "S",
        "T",
        "U",
        "V",
        "W",
        "X",
        "Y",
        "Z",
        " ",
        "$",
        "%",
        "*",
        "+",
        "-",
        ".",
        "/",
        ":"
      ];
      function AlphanumericData(data) {
        this.mode = Mode.ALPHANUMERIC, this.data = data;
      }
      AlphanumericData.getBitsLength = function(length) {
        return 11 * Math.floor(length / 2) + 6 * (length % 2);
      };
      AlphanumericData.prototype.getLength = function() {
        return this.data.length;
      };
      AlphanumericData.prototype.getBitsLength = function() {
        return AlphanumericData.getBitsLength(this.data.length);
      };
      AlphanumericData.prototype.write = function(bitBuffer) {
        let i;
        for (i = 0; i + 2 <= this.data.length; i += 2) {
          let value = ALPHA_NUM_CHARS.indexOf(this.data[i]) * 45;
          value += ALPHA_NUM_CHARS.indexOf(this.data[i + 1]), bitBuffer.put(value, 11);
        }
        this.data.length % 2 && bitBuffer.put(ALPHA_NUM_CHARS.indexOf(this.data[i]), 6);
      };
      module.exports = AlphanumericData;
    }
  });

  // node_modules/qrcode/lib/core/byte-data.js
  var require_byte_data = __commonJS({
    "node_modules/qrcode/lib/core/byte-data.js"(exports, module) {
      var Mode = require_mode();
      function ByteData(data) {
        this.mode = Mode.BYTE, typeof data == "string" ? this.data = new TextEncoder().encode(data) : this.data = new Uint8Array(data);
      }
      ByteData.getBitsLength = function(length) {
        return length * 8;
      };
      ByteData.prototype.getLength = function() {
        return this.data.length;
      };
      ByteData.prototype.getBitsLength = function() {
        return ByteData.getBitsLength(this.data.length);
      };
      ByteData.prototype.write = function(bitBuffer) {
        for (let i = 0, l = this.data.length; i < l; i++)
          bitBuffer.put(this.data[i], 8);
      };
      module.exports = ByteData;
    }
  });

  // node_modules/qrcode/lib/core/kanji-data.js
  var require_kanji_data = __commonJS({
    "node_modules/qrcode/lib/core/kanji-data.js"(exports, module) {
      var Mode = require_mode(), Utils = require_utils();
      function KanjiData(data) {
        this.mode = Mode.KANJI, this.data = data;
      }
      KanjiData.getBitsLength = function(length) {
        return length * 13;
      };
      KanjiData.prototype.getLength = function() {
        return this.data.length;
      };
      KanjiData.prototype.getBitsLength = function() {
        return KanjiData.getBitsLength(this.data.length);
      };
      KanjiData.prototype.write = function(bitBuffer) {
        let i;
        for (i = 0; i < this.data.length; i++) {
          let value = Utils.toSJIS(this.data[i]);
          if (value >= 33088 && value <= 40956)
            value -= 33088;
          else if (value >= 57408 && value <= 60351)
            value -= 49472;
          else
            throw new Error(
              "Invalid SJIS character: " + this.data[i] + `
Make sure your charset is UTF-8`
            );
          value = (value >>> 8 & 255) * 192 + (value & 255), bitBuffer.put(value, 13);
        }
      };
      module.exports = KanjiData;
    }
  });

  // node_modules/dijkstrajs/dijkstra.js
  var require_dijkstra = __commonJS({
    "node_modules/dijkstrajs/dijkstra.js"(exports, module) {
      "use strict";
      var dijkstra = {
        single_source_shortest_paths: function(graph, s, d) {
          var predecessors = {}, costs = {};
          costs[s] = 0;
          var open = dijkstra.PriorityQueue.make();
          open.push(s, 0);
          for (var closest, u, v, cost_of_s_to_u, adjacent_nodes, cost_of_e, cost_of_s_to_u_plus_cost_of_e, cost_of_s_to_v, first_visit; !open.empty(); ) {
            closest = open.pop(), u = closest.value, cost_of_s_to_u = closest.cost, adjacent_nodes = graph[u] || {};
            for (v in adjacent_nodes)
              adjacent_nodes.hasOwnProperty(v) && (cost_of_e = adjacent_nodes[v], cost_of_s_to_u_plus_cost_of_e = cost_of_s_to_u + cost_of_e, cost_of_s_to_v = costs[v], first_visit = typeof costs[v] > "u", (first_visit || cost_of_s_to_v > cost_of_s_to_u_plus_cost_of_e) && (costs[v] = cost_of_s_to_u_plus_cost_of_e, open.push(v, cost_of_s_to_u_plus_cost_of_e), predecessors[v] = u));
          }
          if (typeof d < "u" && typeof costs[d] > "u") {
            var msg = ["Could not find a path from ", s, " to ", d, "."].join("");
            throw new Error(msg);
          }
          return predecessors;
        },
        extract_shortest_path_from_predecessor_list: function(predecessors, d) {
          for (var nodes = [], u = d, predecessor; u; )
            nodes.push(u), predecessor = predecessors[u], u = predecessors[u];
          return nodes.reverse(), nodes;
        },
        find_path: function(graph, s, d) {
          var predecessors = dijkstra.single_source_shortest_paths(graph, s, d);
          return dijkstra.extract_shortest_path_from_predecessor_list(
            predecessors,
            d
          );
        },
        /**
         * A very naive priority queue implementation.
         */
        PriorityQueue: {
          make: function(opts) {
            var T = dijkstra.PriorityQueue, t = {}, key;
            opts = opts || {};
            for (key in T)
              T.hasOwnProperty(key) && (t[key] = T[key]);
            return t.queue = [], t.sorter = opts.sorter || T.default_sorter, t;
          },
          default_sorter: function(a, b) {
            return a.cost - b.cost;
          },
          /**
           * Add a new item to the queue and ensure the highest priority element
           * is at the front of the queue.
           */
          push: function(value, cost) {
            var item = { value, cost };
            this.queue.push(item), this.queue.sort(this.sorter);
          },
          /**
           * Return the highest priority element in the queue.
           */
          pop: function() {
            return this.queue.shift();
          },
          empty: function() {
            return this.queue.length === 0;
          }
        }
      };
      typeof module < "u" && (module.exports = dijkstra);
    }
  });

  // node_modules/qrcode/lib/core/segments.js
  var require_segments = __commonJS({
    "node_modules/qrcode/lib/core/segments.js"(exports) {
      var Mode = require_mode(), NumericData = require_numeric_data(), AlphanumericData = require_alphanumeric_data(), ByteData = require_byte_data(), KanjiData = require_kanji_data(), Regex = require_regex(), Utils = require_utils(), dijkstra = require_dijkstra();
      function getStringByteLength(str) {
        return unescape(encodeURIComponent(str)).length;
      }
      function getSegments(regex, mode, str) {
        let segments = [], result;
        for (; (result = regex.exec(str)) !== null; )
          segments.push({
            data: result[0],
            index: result.index,
            mode,
            length: result[0].length
          });
        return segments;
      }
      function getSegmentsFromString(dataStr) {
        let numSegs = getSegments(Regex.NUMERIC, Mode.NUMERIC, dataStr), alphaNumSegs = getSegments(Regex.ALPHANUMERIC, Mode.ALPHANUMERIC, dataStr), byteSegs, kanjiSegs;
        return Utils.isKanjiModeEnabled() ? (byteSegs = getSegments(Regex.BYTE, Mode.BYTE, dataStr), kanjiSegs = getSegments(Regex.KANJI, Mode.KANJI, dataStr)) : (byteSegs = getSegments(Regex.BYTE_KANJI, Mode.BYTE, dataStr), kanjiSegs = []), numSegs.concat(alphaNumSegs, byteSegs, kanjiSegs).sort(function(s1, s2) {
          return s1.index - s2.index;
        }).map(function(obj) {
          return {
            data: obj.data,
            mode: obj.mode,
            length: obj.length
          };
        });
      }
      function getSegmentBitsLength(length, mode) {
        switch (mode) {
          case Mode.NUMERIC:
            return NumericData.getBitsLength(length);
          case Mode.ALPHANUMERIC:
            return AlphanumericData.getBitsLength(length);
          case Mode.KANJI:
            return KanjiData.getBitsLength(length);
          case Mode.BYTE:
            return ByteData.getBitsLength(length);
        }
      }
      function mergeSegments(segs) {
        return segs.reduce(function(acc, curr) {
          let prevSeg = acc.length - 1 >= 0 ? acc[acc.length - 1] : null;
          return prevSeg && prevSeg.mode === curr.mode ? (acc[acc.length - 1].data += curr.data, acc) : (acc.push(curr), acc);
        }, []);
      }
      function buildNodes(segs) {
        let nodes = [];
        for (let i = 0; i < segs.length; i++) {
          let seg = segs[i];
          switch (seg.mode) {
            case Mode.NUMERIC:
              nodes.push([
                seg,
                { data: seg.data, mode: Mode.ALPHANUMERIC, length: seg.length },
                { data: seg.data, mode: Mode.BYTE, length: seg.length }
              ]);
              break;
            case Mode.ALPHANUMERIC:
              nodes.push([
                seg,
                { data: seg.data, mode: Mode.BYTE, length: seg.length }
              ]);
              break;
            case Mode.KANJI:
              nodes.push([
                seg,
                { data: seg.data, mode: Mode.BYTE, length: getStringByteLength(seg.data) }
              ]);
              break;
            case Mode.BYTE:
              nodes.push([
                { data: seg.data, mode: Mode.BYTE, length: getStringByteLength(seg.data) }
              ]);
          }
        }
        return nodes;
      }
      function buildGraph(nodes, version) {
        let table = {}, graph = { start: {} }, prevNodeIds = ["start"];
        for (let i = 0; i < nodes.length; i++) {
          let nodeGroup = nodes[i], currentNodeIds = [];
          for (let j = 0; j < nodeGroup.length; j++) {
            let node = nodeGroup[j], key = "" + i + j;
            currentNodeIds.push(key), table[key] = { node, lastCount: 0 }, graph[key] = {};
            for (let n = 0; n < prevNodeIds.length; n++) {
              let prevNodeId = prevNodeIds[n];
              table[prevNodeId] && table[prevNodeId].node.mode === node.mode ? (graph[prevNodeId][key] = getSegmentBitsLength(table[prevNodeId].lastCount + node.length, node.mode) - getSegmentBitsLength(table[prevNodeId].lastCount, node.mode), table[prevNodeId].lastCount += node.length) : (table[prevNodeId] && (table[prevNodeId].lastCount = node.length), graph[prevNodeId][key] = getSegmentBitsLength(node.length, node.mode) + 4 + Mode.getCharCountIndicator(node.mode, version));
            }
          }
          prevNodeIds = currentNodeIds;
        }
        for (let n = 0; n < prevNodeIds.length; n++)
          graph[prevNodeIds[n]].end = 0;
        return { map: graph, table };
      }
      function buildSingleSegment(data, modesHint) {
        let mode, bestMode = Mode.getBestModeForData(data);
        if (mode = Mode.from(modesHint, bestMode), mode !== Mode.BYTE && mode.bit < bestMode.bit)
          throw new Error('"' + data + '" cannot be encoded with mode ' + Mode.toString(mode) + `.
 Suggested mode is: ` + Mode.toString(bestMode));
        switch (mode === Mode.KANJI && !Utils.isKanjiModeEnabled() && (mode = Mode.BYTE), mode) {
          case Mode.NUMERIC:
            return new NumericData(data);
          case Mode.ALPHANUMERIC:
            return new AlphanumericData(data);
          case Mode.KANJI:
            return new KanjiData(data);
          case Mode.BYTE:
            return new ByteData(data);
        }
      }
      exports.fromArray = function(array) {
        return array.reduce(function(acc, seg) {
          return typeof seg == "string" ? acc.push(buildSingleSegment(seg, null)) : seg.data && acc.push(buildSingleSegment(seg.data, seg.mode)), acc;
        }, []);
      };
      exports.fromString = function(data, version) {
        let segs = getSegmentsFromString(data, Utils.isKanjiModeEnabled()), nodes = buildNodes(segs), graph = buildGraph(nodes, version), path = dijkstra.find_path(graph.map, "start", "end"), optimizedSegs = [];
        for (let i = 1; i < path.length - 1; i++)
          optimizedSegs.push(graph.table[path[i]].node);
        return exports.fromArray(mergeSegments(optimizedSegs));
      };
      exports.rawSplit = function(data) {
        return exports.fromArray(
          getSegmentsFromString(data, Utils.isKanjiModeEnabled())
        );
      };
    }
  });

  // node_modules/qrcode/lib/core/qrcode.js
  var require_qrcode = __commonJS({
    "node_modules/qrcode/lib/core/qrcode.js"(exports) {
      var Utils = require_utils(), ECLevel = require_error_correction_level(), BitBuffer = require_bit_buffer(), BitMatrix = require_bit_matrix(), AlignmentPattern = require_alignment_pattern(), FinderPattern = require_finder_pattern(), MaskPattern = require_mask_pattern(), ECCode = require_error_correction_code(), ReedSolomonEncoder = require_reed_solomon_encoder(), Version = require_version(), FormatInfo = require_format_info(), Mode = require_mode(), Segments = require_segments();
      function setupFinderPattern(matrix, version) {
        let size = matrix.size, pos = FinderPattern.getPositions(version);
        for (let i = 0; i < pos.length; i++) {
          let row = pos[i][0], col = pos[i][1];
          for (let r = -1; r <= 7; r++)
            if (!(row + r <= -1 || size <= row + r))
              for (let c = -1; c <= 7; c++)
                col + c <= -1 || size <= col + c || (r >= 0 && r <= 6 && (c === 0 || c === 6) || c >= 0 && c <= 6 && (r === 0 || r === 6) || r >= 2 && r <= 4 && c >= 2 && c <= 4 ? matrix.set(row + r, col + c, !0, !0) : matrix.set(row + r, col + c, !1, !0));
        }
      }
      function setupTimingPattern(matrix) {
        let size = matrix.size;
        for (let r = 8; r < size - 8; r++) {
          let value = r % 2 === 0;
          matrix.set(r, 6, value, !0), matrix.set(6, r, value, !0);
        }
      }
      function setupAlignmentPattern(matrix, version) {
        let pos = AlignmentPattern.getPositions(version);
        for (let i = 0; i < pos.length; i++) {
          let row = pos[i][0], col = pos[i][1];
          for (let r = -2; r <= 2; r++)
            for (let c = -2; c <= 2; c++)
              r === -2 || r === 2 || c === -2 || c === 2 || r === 0 && c === 0 ? matrix.set(row + r, col + c, !0, !0) : matrix.set(row + r, col + c, !1, !0);
        }
      }
      function setupVersionInfo(matrix, version) {
        let size = matrix.size, bits = Version.getEncodedBits(version), row, col, mod;
        for (let i = 0; i < 18; i++)
          row = Math.floor(i / 3), col = i % 3 + size - 8 - 3, mod = (bits >> i & 1) === 1, matrix.set(row, col, mod, !0), matrix.set(col, row, mod, !0);
      }
      function setupFormatInfo(matrix, errorCorrectionLevel, maskPattern) {
        let size = matrix.size, bits = FormatInfo.getEncodedBits(errorCorrectionLevel, maskPattern), i, mod;
        for (i = 0; i < 15; i++)
          mod = (bits >> i & 1) === 1, i < 6 ? matrix.set(i, 8, mod, !0) : i < 8 ? matrix.set(i + 1, 8, mod, !0) : matrix.set(size - 15 + i, 8, mod, !0), i < 8 ? matrix.set(8, size - i - 1, mod, !0) : i < 9 ? matrix.set(8, 15 - i - 1 + 1, mod, !0) : matrix.set(8, 15 - i - 1, mod, !0);
        matrix.set(size - 8, 8, 1, !0);
      }
      function setupData(matrix, data) {
        let size = matrix.size, inc = -1, row = size - 1, bitIndex = 7, byteIndex = 0;
        for (let col = size - 1; col > 0; col -= 2)
          for (col === 6 && col--; ; ) {
            for (let c = 0; c < 2; c++)
              if (!matrix.isReserved(row, col - c)) {
                let dark = !1;
                byteIndex < data.length && (dark = (data[byteIndex] >>> bitIndex & 1) === 1), matrix.set(row, col - c, dark), bitIndex--, bitIndex === -1 && (byteIndex++, bitIndex = 7);
              }
            if (row += inc, row < 0 || size <= row) {
              row -= inc, inc = -inc;
              break;
            }
          }
      }
      function createData(version, errorCorrectionLevel, segments) {
        let buffer = new BitBuffer();
        segments.forEach(function(data) {
          buffer.put(data.mode.bit, 4), buffer.put(data.getLength(), Mode.getCharCountIndicator(data.mode, version)), data.write(buffer);
        });
        let totalCodewords = Utils.getSymbolTotalCodewords(version), ecTotalCodewords = ECCode.getTotalCodewordsCount(version, errorCorrectionLevel), dataTotalCodewordsBits = (totalCodewords - ecTotalCodewords) * 8;
        for (buffer.getLengthInBits() + 4 <= dataTotalCodewordsBits && buffer.put(0, 4); buffer.getLengthInBits() % 8 !== 0; )
          buffer.putBit(0);
        let remainingByte = (dataTotalCodewordsBits - buffer.getLengthInBits()) / 8;
        for (let i = 0; i < remainingByte; i++)
          buffer.put(i % 2 ? 17 : 236, 8);
        return createCodewords(buffer, version, errorCorrectionLevel);
      }
      function createCodewords(bitBuffer, version, errorCorrectionLevel) {
        let totalCodewords = Utils.getSymbolTotalCodewords(version), ecTotalCodewords = ECCode.getTotalCodewordsCount(version, errorCorrectionLevel), dataTotalCodewords = totalCodewords - ecTotalCodewords, ecTotalBlocks = ECCode.getBlocksCount(version, errorCorrectionLevel), blocksInGroup2 = totalCodewords % ecTotalBlocks, blocksInGroup1 = ecTotalBlocks - blocksInGroup2, totalCodewordsInGroup1 = Math.floor(totalCodewords / ecTotalBlocks), dataCodewordsInGroup1 = Math.floor(dataTotalCodewords / ecTotalBlocks), dataCodewordsInGroup2 = dataCodewordsInGroup1 + 1, ecCount = totalCodewordsInGroup1 - dataCodewordsInGroup1, rs = new ReedSolomonEncoder(ecCount), offset = 0, dcData = new Array(ecTotalBlocks), ecData = new Array(ecTotalBlocks), maxDataSize = 0, buffer = new Uint8Array(bitBuffer.buffer);
        for (let b = 0; b < ecTotalBlocks; b++) {
          let dataSize = b < blocksInGroup1 ? dataCodewordsInGroup1 : dataCodewordsInGroup2;
          dcData[b] = buffer.slice(offset, offset + dataSize), ecData[b] = rs.encode(dcData[b]), offset += dataSize, maxDataSize = Math.max(maxDataSize, dataSize);
        }
        let data = new Uint8Array(totalCodewords), index = 0, i, r;
        for (i = 0; i < maxDataSize; i++)
          for (r = 0; r < ecTotalBlocks; r++)
            i < dcData[r].length && (data[index++] = dcData[r][i]);
        for (i = 0; i < ecCount; i++)
          for (r = 0; r < ecTotalBlocks; r++)
            data[index++] = ecData[r][i];
        return data;
      }
      function createSymbol(data, version, errorCorrectionLevel, maskPattern) {
        let segments;
        if (Array.isArray(data))
          segments = Segments.fromArray(data);
        else if (typeof data == "string") {
          let estimatedVersion = version;
          if (!estimatedVersion) {
            let rawSegments = Segments.rawSplit(data);
            estimatedVersion = Version.getBestVersionForData(rawSegments, errorCorrectionLevel);
          }
          segments = Segments.fromString(data, estimatedVersion || 40);
        } else
          throw new Error("Invalid data");
        let bestVersion = Version.getBestVersionForData(segments, errorCorrectionLevel);
        if (!bestVersion)
          throw new Error("The amount of data is too big to be stored in a QR Code");
        if (!version)
          version = bestVersion;
        else if (version < bestVersion)
          throw new Error(
            `
The chosen QR Code version cannot contain this amount of data.
Minimum version required to store current data is: ` + bestVersion + `.
`
          );
        let dataBits = createData(version, errorCorrectionLevel, segments), moduleCount = Utils.getSymbolSize(version), modules = new BitMatrix(moduleCount);
        return setupFinderPattern(modules, version), setupTimingPattern(modules), setupAlignmentPattern(modules, version), setupFormatInfo(modules, errorCorrectionLevel, 0), version >= 7 && setupVersionInfo(modules, version), setupData(modules, dataBits), isNaN(maskPattern) && (maskPattern = MaskPattern.getBestMask(
          modules,
          setupFormatInfo.bind(null, modules, errorCorrectionLevel)
        )), MaskPattern.applyMask(maskPattern, modules), setupFormatInfo(modules, errorCorrectionLevel, maskPattern), {
          modules,
          version,
          errorCorrectionLevel,
          maskPattern,
          segments
        };
      }
      exports.create = function(data, options) {
        if (typeof data > "u" || data === "")
          throw new Error("No input text");
        let errorCorrectionLevel = ECLevel.M, version, mask;
        return typeof options < "u" && (errorCorrectionLevel = ECLevel.from(options.errorCorrectionLevel, ECLevel.M), version = Version.from(options.version), mask = MaskPattern.from(options.maskPattern), options.toSJISFunc && Utils.setToSJISFunction(options.toSJISFunc)), createSymbol(data, version, errorCorrectionLevel, mask);
      };
    }
  });

  // node_modules/qrcode/lib/renderer/utils.js
  var require_utils2 = __commonJS({
    "node_modules/qrcode/lib/renderer/utils.js"(exports) {
      function hex2rgba(hex) {
        if (typeof hex == "number" && (hex = hex.toString()), typeof hex != "string")
          throw new Error("Color should be defined as hex string");
        let hexCode = hex.slice().replace("#", "").split("");
        if (hexCode.length < 3 || hexCode.length === 5 || hexCode.length > 8)
          throw new Error("Invalid hex color: " + hex);
        (hexCode.length === 3 || hexCode.length === 4) && (hexCode = Array.prototype.concat.apply([], hexCode.map(function(c) {
          return [c, c];
        }))), hexCode.length === 6 && hexCode.push("F", "F");
        let hexValue = parseInt(hexCode.join(""), 16);
        return {
          r: hexValue >> 24 & 255,
          g: hexValue >> 16 & 255,
          b: hexValue >> 8 & 255,
          a: hexValue & 255,
          hex: "#" + hexCode.slice(0, 6).join("")
        };
      }
      exports.getOptions = function(options) {
        options || (options = {}), options.color || (options.color = {});
        let margin = typeof options.margin > "u" || options.margin === null || options.margin < 0 ? 4 : options.margin, width = options.width && options.width >= 21 ? options.width : void 0, scale = options.scale || 4;
        return {
          width,
          scale: width ? 4 : scale,
          margin,
          color: {
            dark: hex2rgba(options.color.dark || "#000000ff"),
            light: hex2rgba(options.color.light || "#ffffffff")
          },
          type: options.type,
          rendererOpts: options.rendererOpts || {}
        };
      };
      exports.getScale = function(qrSize, opts) {
        return opts.width && opts.width >= qrSize + opts.margin * 2 ? opts.width / (qrSize + opts.margin * 2) : opts.scale;
      };
      exports.getImageWidth = function(qrSize, opts) {
        let scale = exports.getScale(qrSize, opts);
        return Math.floor((qrSize + opts.margin * 2) * scale);
      };
      exports.qrToImageData = function(imgData, qr, opts) {
        let size = qr.modules.size, data = qr.modules.data, scale = exports.getScale(size, opts), symbolSize = Math.floor((size + opts.margin * 2) * scale), scaledMargin = opts.margin * scale, palette = [opts.color.light, opts.color.dark];
        for (let i = 0; i < symbolSize; i++)
          for (let j = 0; j < symbolSize; j++) {
            let posDst = (i * symbolSize + j) * 4, pxColor = opts.color.light;
            if (i >= scaledMargin && j >= scaledMargin && i < symbolSize - scaledMargin && j < symbolSize - scaledMargin) {
              let iSrc = Math.floor((i - scaledMargin) / scale), jSrc = Math.floor((j - scaledMargin) / scale);
              pxColor = palette[data[iSrc * size + jSrc] ? 1 : 0];
            }
            imgData[posDst++] = pxColor.r, imgData[posDst++] = pxColor.g, imgData[posDst++] = pxColor.b, imgData[posDst] = pxColor.a;
          }
      };
    }
  });

  // node_modules/qrcode/lib/renderer/canvas.js
  var require_canvas = __commonJS({
    "node_modules/qrcode/lib/renderer/canvas.js"(exports) {
      var Utils = require_utils2();
      function clearCanvas(ctx, canvas, size) {
        ctx.clearRect(0, 0, canvas.width, canvas.height), canvas.style || (canvas.style = {}), canvas.height = size, canvas.width = size, canvas.style.height = size + "px", canvas.style.width = size + "px";
      }
      function getCanvasElement() {
        try {
          return document.createElement("canvas");
        } catch {
          throw new Error("You need to specify a canvas element");
        }
      }
      exports.render = function(qrData, canvas, options) {
        let opts = options, canvasEl = canvas;
        typeof opts > "u" && (!canvas || !canvas.getContext) && (opts = canvas, canvas = void 0), canvas || (canvasEl = getCanvasElement()), opts = Utils.getOptions(opts);
        let size = Utils.getImageWidth(qrData.modules.size, opts), ctx = canvasEl.getContext("2d"), image = ctx.createImageData(size, size);
        return Utils.qrToImageData(image.data, qrData, opts), clearCanvas(ctx, canvasEl, size), ctx.putImageData(image, 0, 0), canvasEl;
      };
      exports.renderToDataURL = function(qrData, canvas, options) {
        let opts = options;
        typeof opts > "u" && (!canvas || !canvas.getContext) && (opts = canvas, canvas = void 0), opts || (opts = {});
        let canvasEl = exports.render(qrData, canvas, opts), type = opts.type || "image/png", rendererOpts = opts.rendererOpts || {};
        return canvasEl.toDataURL(type, rendererOpts.quality);
      };
    }
  });

  // node_modules/qrcode/lib/renderer/svg-tag.js
  var require_svg_tag = __commonJS({
    "node_modules/qrcode/lib/renderer/svg-tag.js"(exports) {
      var Utils = require_utils2();
      function getColorAttrib(color, attrib) {
        let alpha = color.a / 255, str = attrib + '="' + color.hex + '"';
        return alpha < 1 ? str + " " + attrib + '-opacity="' + alpha.toFixed(2).slice(1) + '"' : str;
      }
      function svgCmd(cmd, x, y) {
        let str = cmd + x;
        return typeof y < "u" && (str += " " + y), str;
      }
      function qrToPath(data, size, margin) {
        let path = "", moveBy = 0, newRow = !1, lineLength = 0;
        for (let i = 0; i < data.length; i++) {
          let col = Math.floor(i % size), row = Math.floor(i / size);
          !col && !newRow && (newRow = !0), data[i] ? (lineLength++, i > 0 && col > 0 && data[i - 1] || (path += newRow ? svgCmd("M", col + margin, 0.5 + row + margin) : svgCmd("m", moveBy, 0), moveBy = 0, newRow = !1), col + 1 < size && data[i + 1] || (path += svgCmd("h", lineLength), lineLength = 0)) : moveBy++;
        }
        return path;
      }
      exports.render = function(qrData, options, cb) {
        let opts = Utils.getOptions(options), size = qrData.modules.size, data = qrData.modules.data, qrcodesize = size + opts.margin * 2, bg = opts.color.light.a ? "<path " + getColorAttrib(opts.color.light, "fill") + ' d="M0 0h' + qrcodesize + "v" + qrcodesize + 'H0z"/>' : "", path = "<path " + getColorAttrib(opts.color.dark, "stroke") + ' d="' + qrToPath(data, size, opts.margin) + '"/>', viewBox = 'viewBox="0 0 ' + qrcodesize + " " + qrcodesize + '"', svgTag = '<svg xmlns="http://www.w3.org/2000/svg" ' + (opts.width ? 'width="' + opts.width + '" height="' + opts.width + '" ' : "") + viewBox + ' shape-rendering="crispEdges">' + bg + path + `</svg>
`;
        return typeof cb == "function" && cb(null, svgTag), svgTag;
      };
    }
  });

  // node_modules/qrcode/lib/browser.js
  var require_browser = __commonJS({
    "node_modules/qrcode/lib/browser.js"(exports) {
      var canPromise = require_can_promise(), QRCode4 = require_qrcode(), CanvasRenderer = require_canvas(), SvgRenderer = require_svg_tag();
      function renderCanvas(renderFunc, canvas, text, opts, cb) {
        let args = [].slice.call(arguments, 1), argsNum = args.length, isLastArgCb = typeof args[argsNum - 1] == "function";
        if (!isLastArgCb && !canPromise())
          throw new Error("Callback required as last argument");
        if (isLastArgCb) {
          if (argsNum < 2)
            throw new Error("Too few arguments provided");
          argsNum === 2 ? (cb = text, text = canvas, canvas = opts = void 0) : argsNum === 3 && (canvas.getContext && typeof cb > "u" ? (cb = opts, opts = void 0) : (cb = opts, opts = text, text = canvas, canvas = void 0));
        } else {
          if (argsNum < 1)
            throw new Error("Too few arguments provided");
          return argsNum === 1 ? (text = canvas, canvas = opts = void 0) : argsNum === 2 && !canvas.getContext && (opts = text, text = canvas, canvas = void 0), new Promise(function(resolve, reject) {
            try {
              let data = QRCode4.create(text, opts);
              resolve(renderFunc(data, canvas, opts));
            } catch (e) {
              reject(e);
            }
          });
        }
        try {
          let data = QRCode4.create(text, opts);
          cb(null, renderFunc(data, canvas, opts));
        } catch (e) {
          cb(e);
        }
      }
      exports.create = QRCode4.create;
      exports.toCanvas = renderCanvas.bind(null, CanvasRenderer.render);
      exports.toDataURL = renderCanvas.bind(null, CanvasRenderer.renderToDataURL);
      exports.toString = renderCanvas.bind(null, function(data, _, opts) {
        return SvgRenderer.render(data, opts);
      });
    }
  });

  // packages/plugin/src/client/brand.ts
  var brandIcon = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAQAAAAEACAIAAADTED8xAAAfLklEQVR42u2dd5xV1bn+n3ftvU8/ZwptCoh0jIiKRkHEgp3k2q4xVqwURSzotZDE8rvJ1cRoFDViT2KSq5+rieWqXCsGFWMHkR5QmEIdZub0s/da6/fHGUkUEAbmnNlnn/f5HPlPZpjZ372et6z3JQwcCharXCX4R8BiAFgsBoDFYgBYLAaAxWIAWCwGgMViAFgsBoDFYgBYLAaAxWIAWCwGgMViAFgsBoDFYgBYLAaAxWIAWCwGgMViAFgsBoDFYgBYLAaAxWIAWCwGgMViAFgsBoDFYgBYLAaAxWIAWCwGgMViAFgsBoDFYgBYLAaAxWIAWCwGgMViAFgsBoDFYgBYLAaAxWIAWCwGgMViAFgsBoDFYgBYLAaAxWIAWCwGgMX6V5mF/eup4z/PSmt+hhiAHT/9joRUIE8yoGGaEIIZYAB2IKmM6kry+bVyiDz1oGiASDhbWpHLwTSZAQZg2+CCkHXMml57/eE+sgxo6alzQGmyAumFi9ZOvFpLCcNgBkpUhIFDC/V3GwZaWiunTay/7WbptJFheMoAKWkYFVv++mzT1JkUi2il+GEqRRmo6lG4AJFCwcw7H5qD6sL77i+zSYCglEc+GspJhUeMUsJOvTqPImEwAwzA9r6CmXr775ETDvf1qdEyByFA5I0PkdAyEx03NrNmTfbDBcwAA7A9WaZuj6cWLqk8bQIMAWjvBAPUYYYixxyRnP+Rs3oNQgEoDgYYgG8ZoWDQWb7KSSdjxx2vnDQJD1XfiLRyRCAUGTe6/aU3VFsclsUBMQPwrZyJolAw897H5uD68IgDle0pBoiEtnNWde/AgcPbn30F0BBcX2cAtpcUSr39fuSEsb7eNdrJeSkrSkIoOx3oP9Sor0489yoF/HwIMADlFAx0MJAKjzxIqUzq9XdLICAWAoJABOHWD339ZyHfJoWsA2z7xUxTb2qpvOy8up/fIrOtHqsMQGtoCF9w7ZRr48/OoR5V2nHc+90mU4B2e5JBawiBUNAjAOTflLotXvvQ7dWnneZ4kAFFwlLp7JdnTMouWIxoBFK6EVQiOvkHiIYhpXu7FbWGZaI9rl98pXCHQLEBABEcKQL+vV98IjBksMqlPBYyaiUNXyj71dovT7lItrTC73eXFzIE2uN0wTl0wbnIZF3tQrVCKKR/PUu/8hpCwQL9GIsOQL5FIp7wH7TfgP95FCYBXmsX1dIx/BWJ+fPXnjVNG8JFHaOGgfY4jR1NN85AKp1v6nNpgcWRqIjpv76gH3oClbHCVVeKGASXSWUgHxDn0sEBw0RNZeL5VykUcAUAQiCbRV2tuHFGRwdrPg524UdrRCJYvFTPmg2/3ytZIJRLZaAj1LFT4QMOlrlU+s33XJEU0hpE4vprsFc/ZLLudZ5awzSRSKo77kJbHL7CFha7CQCvVwY6isQyGzlqXGb5ytxnX1C4WxkwBBIJungiHT0O8QTcnHvQQCCg75+NBYtQ+BeH6E7QfZZqa2+85laVzoA811JPBNJQTv1v/tN/4L66Pd5tj13e+o8/kk6ZgG78NnZFUiIW0S+8rOfOQ6wYObRuPQG8HgzkO4WMUCQ89uD2F17VyRSsol8fEwLpDPbuL66/eqsRcumPSymEw1i0RN/7W/h8xalSdCsA5RAMkFB2xupV7x8xuP0vL3d0gxfzFFIKliVuvBY1fZDLsfV3GQBlEAyQECqXCg7ax+gZTbzwelGTQkIglaKpl9BhhyDB1t+1AHi6TWhrp1Bk1CFOOp6e+36RkkKGgXicTjqezv2x2wNfKVER1c+9pJ99HrEopPJiM1w5BwMAEWmVix41Lr1kaW7hUgqHCsuAEEinMXSwuHZ6RyjJ1t+9AJRBMAAiQBGJyPjD43PflU3rUbiuaSJIiWBQzLwO1dWwbbb+JTAaUWuNUHD9Tb9Mr1hi+L14v5aEklmzsrLvQ78SVRXIFqwaRYRsjiZfhIEDkE67uttKAz6ffuQJfLUWwUDxf+nCXS8Db1cGABKGzCaCQ4bX3/9zSEWqAH1Q+az/yRNo/JGc9S8dC1Q+wUA+KTRkX1EVSrz4OoWCXcm5IZBMYb99xVWXI2dDuDiX0K3W360AlEMw8PUVysjBh9jtWzJ/+4Aioa7pdiSC7SAWEzOvQzQKx3Zv4Nvd1t/FAJRDmxBABK2c6NFHpBYtthct75qkEBFyObrmCtp3H6RSnPUv2f0AZRAMgAhaQui+9/2X73uD9Z7n6Q0D8QSdcSodProEsv7dbf1dfwKUQTAAIu3YZrQiNGZU23NzdCa7+4OmDQPxBA4+UEybjHSGrX/pA1BGwUDGX7OXb9he7X95hQxzd8weEXI59OwhbroOgQCUZOvvCQDKJBgQQtmp0NCRFLOSL725O0khAqQU112FIYOQyrg96+8O6186AHi9TWhrUih6yBh7y6bMOx927skwBNoTdP5ZdMIxJZD176aGn1IGoByCgX8mhcalFiyyl6zc1aSQYaA9gcPHiMkXIeXu+Rous/6lA0B5BAN5Asi0IkePjb/6ttywGf6ddQp965K7Umz94dU1qd5vEwIghLYzVs9efR/+lYiEdn55RSkYhrhiCiorkbPdPeGnmxt+Sn9PcDlUBgAYhszGQ/uOrL33NuRs+o7ri4ZAMknnn439RyCZhCE46+9dC1RWwUA+KTR8JEJG8uW5FN5eUmjrJfeLzkMi6erA163WvwQBKJNgoGOmUDoyekxu47rMex9/OylUQpfcXWz9SxOA8qgMfD0X2YkdfUTykwXO8lUUCnZ0y5XQJXdXZv1LNgYot2CACErCZ/Z94HZr4F468XVnGxHSabr4fOwz1O15T3db/1I+AcojGAARnJxZ0SN4yMj2v87Rtg2fD23tpXHJ3fXWv5QBKJtgAPnNS/UDrIG18edeI9um4UNohusvuZeC9S9xAMomGOhICn3vQG04qfc/E7fehKoqV19yLxHr3637Abp8z8Azj8IgLR0qZhuwRscGq2J8LRKkG9/6sC1UaWipQe5u+Inpv7yoH37cPQ0/HgVg69KxqefW/+I/NbLFXfdAgK2lrYtxvmsQwbDWfLoi1Z4WpnCpq1YKoRAWL1W3/AJEJXEmlzYAW9864aPGiHAQsjj9MBrCQCqFfYb1unxiIOSXUlKhv67WROTY8suFq52sQwa5jgGtYRhIZ9TMW9G0DgF/SXSsmF5wyqaZfGUutCrKCaBBAo6NaBTHnpBb2tD/e32NgF9LVdgvTqS0tgJW/fC+az7/Csp9y43yDT+zHsRXaxGLujbv6UUAtEZFhIr2RBB0JituuIb22ye7eUvT8qZ+I/oX4YsTkXRkuCJcO7iucVmDcFX/z1brP3deCT39JZ4F+vaO3qJ8hEBbO51xKv3bSWhtE5aVTWWVI2O9KnThDRgRKalCFSFAJ1sSwiWlgNLJ+qPkK8HdvmM0kcDBB9LZP0I8CcPQWgvLaGlq2bx2o2GZRQiI8+dAr/69K3pXStuhbg8081n/tnb1wMNwJEpt8TMD0KmBmzZ69hCXTwLhn8UdDWEa61dviG9uNyyjKEkhKKVqh9QFK0LSkd0cDLi4158B6PLnTorLLkVtH2Ry3x49Qmha1pRNZg2jKAwoTQbVD+9r+a3uLAyUSMMPA9A1RTf60WkYcwjiiW0voAghHNtpXNIgHSmKUKYlUlL5Ar764X1JdFNKNG/9F36hn/xvhELur3kxAHv09OOQg+jH/563/tu9tGmYRiaRblreVJz3cUdSqDJcM6hWSUVFPgVK3PozAJ2y/ln06SUunwStseOXrdbasMz4prYNq9cbplGEtzIRSdupqq3q2a+ndIobEJe49WcAOve2E5ddij69kN1Jy53WWljm5rWbWpo2FykgJpKO7L13n1gxk0Klb/0ZgM5Y/zNPx6EHb9f6b58W01j3j3WJlrhhFikppLWuHVIbjBUlKeQJ688A7FrWP57A6O/Tmad37gIKAUDjssZsKisMUQQGlFLCEPXD+5o+U6tCJoW8Yv0ZgJ3+YAjZHGr6iMsnddrgapAQTs5pXNqgpCpCUihfIfYFffXD+xJQwPDDK9afAdiV3gqIaZPQs8dOrf92/3fDNDLxYieFIlWRPoNqlSxMr5yHrL/neoG63PxsnTgb3/2Js8IwMvG01oj1iBWhXEVEWupwZVgpldrS1Z1CpdzwwydA57P+Yw+lM07Zw7vnWmthmpvXbmppbilWUgjSkX327hPtVdGVSSHPWX8GYMcTZzMZ1NWKqZfC6ZIjXgtDrF/ZnNiSKGZSqG5oXSAalE4X3dTxnPVnAHZ80AsS0yajR3WXTZwlaKBxWWMunStiUsjIJ4WU2uObOl60/gzAjifOnnMmRu2PRKLLJs5qkCAnazcubdDFSwpJf8hfN6wee5gU8lbWnwHYybIJOvwwOu3krh87pWGYRro91bSiuTijK/JJoWh1tGZgjXJ2d2uYd60/A7A969+vnqZeDMcpkC83LLN9Q+uGLzcUJxggImnL6voe1X17qt0LiL1r/RmAba2/ENMmo6oSdqGWTWithWlsWrNxS/MWsyjXxzqSQgP7RHvGOp0U8rT1ZwC2sf7nnYUD9kMiWeiha8IQ6/7RnGxNFikppAGNuqH1gUhnkkJet/4MwDet/5GH06k/LNLEWYJWunFpg53JCUMUfG4mQSllmEb98L6mtWtJoTKw/gzAvyyb6N+XJl8MO4diddKTQXbWbljaoJUuwlZ3IpJS+iOBumF10LuQFCoD688AdNzxhWmIaVNQEYPtFG+UXz4p1JZqXtEkijLmNn91Jtoj1mdgjXK+8xAoD+vPvUD5GScpuuR8Ourwbhm3Lwwj3Z4CIVodVVJR4WcKaalDVSFpy1RrcvudQh5t+OETYAfW/+gj6OQJ3bVgPZ8U2vjVxtZ1xUsKKUf1GVgT6RGT9jYBcTlZ//IGQAik09h7L5p84e60Onfx9yKaVzYn25KGWZR1TxoA6obV+cPbzPQtJ+tfxgAQQUpYlpg+BdEoHKebp3gLaKWbljbYGZuMws89JyilTMusH97XMA219SkvM+tfxgAIQjpNF56LffdBMtn9q1Y0yBC5jN24LJ8UKlKXRCAarBta18Fb2WT9yx6A/IrpY46iH5zYXdZ/R9fHUq3JdSubhRAoUpeEE+tZ0XtAH2U7+fV7ZWX9yzILtHXF9H9c5cIV0/mkEBEiPSpU4Yf8EJGWKlIZcWw7Hc/gocfw2efuX+nFJ8CeWX+/T0yfgnC4+63/dpNChtjQsLm1caPpC+giPIhE0rZrhgyKLF+iX59LJTXXnwHoPADpNF10HoYPc+mKaaXh99GW1uYfTUl+utDwFeNx1FoLEsbChTAMlEPav0wBMAzE43TceJpw/J5cci94dC41Hn5cLVnWeMXP7PVNZAULaki0dEx/1aY//qntz88jGtFSMQAetf6pNIYMoksuQCbj0tWFUiEc1n96Sn/wMdX2sVd82TBtJhwHomDFASkNfyz56YcbfnY3ImE377LmIHjPnI9S8FnixmvRuxdyOTeaHykRi+q58/RjTyIShiMRDjmLV9gtLRUnnqCdbNc3zGlNhk+2ta6ZeJXc1IKAD4oB8O7rn6ZeTIcegkTCjeZHKYSC+HKN/uU9IHTwqRSFQ5n3PkYsEB19uLKT1LXcai2sQMOVMzPvfEgVsTKMfcvDAuWt/4nH0AnHudT653frZrJq1oNIJmGaW62IVoqqKjb+v3tb57xs+qu0dLrQ+hu+qo0PPJL4yxyqrtSFuQLKALjh3Z/C0CF00USk0y61/lojGNCP/h5LVyAU+kbIq7Umgt/XfNUtyS8WGv6o7or3tJaO6a9sn/fWxtt/i6qYdiTKW8Kz1t+RCIXE9CkI+iGlGwHIW///naNffWP7u3WVgs+nEqnGKTfYmzYKa48b1JQSVjDXvLb56lshCMQXYj0MQCZDl07E4EFIpV0Z+H7dfvO7PyIU3GESRkqKhO3lqxuvmAmpQHuQFNIACSg0XnOrs7aZgsFyK/qWDQD5hp8Jx9Nx491r/X0WWlvVfbNhy+/OdWrHQVVF6rV3mn52u2GF9O6ma7SShhVbf+d9qdfmUVVFmVt/72aB8ln/YUPEtdM7Jvy40/37LHXPA/hiCcK70H6TTwq9+zFVhqKHjt2NpFC+5tX68ksbZv6SKmNaSn70vQhAvuEnGBQzr0V1FWzbvVn/p57Fi3MQ60QKkgL+5Gvz/CMHh4aOUHaqEwwoZfhDmVUrGy68Vmvtxp8JW6Au3OhIky7AwAFIp1369EcjmP+BfuoZRDtz7ySfFLKspitvTi9d1ImkkNYgQ6WzTVferLa0wucr26Kv1wHIW/8fnkjHHOVS668UAgE0NqvfPrI7355S8PtUW7xhyg1Oy2Zh+XclitVKCSvcfNudmfmflGe/Z3kAIASSSey7D11wLlKuzPprQAhIqe5/CJtb4LN2500sJUUjucUrG6bPhMJOk0Lakaa/quWpp9see5p6VHHg69EYIG/9QyFx03Udwz1daH60QiSsH/8D5s5DLLb71w6VonDQXrjMScYrjjtOOdkdjZvWUhqBSPrzBY2Tb4TP4mfduwAIgXSGpk+lA0cimXSj+ZESsZh+fa7+/Z8QjexxPUtTOJSZ95HoGY18f4zKbS8ppLUwLBWPr5l4tdywqZzb3bxugfLW/5QJdPQRaHdtu1sIK1bqR34Hv79Lrp1opagisv7mu9rfet0MVG6nU0hrMvxNN/0it2gZRcKQXPPyJAB56z9yXzr/bKRSXbbTpcs3S6dSatZspFL/2u62x1e5BAyj8YqfplcsNfxRreQ3290qNz78ePzp/6UelWz9PQoAEWwHFTFxxRSYhkvzG1rD79MPP4GV//h2u9ueHyx+n9rS3jD5eqd1izA7kkJaOoa/Ij7/nY0/v49rXl4/AWybJl+MvfoinXFvzev5l/Ubc1GIFGQ+KbRoeeNVP4UWIAEphRW0NzQ3XXULNLQQYOfvzSDYMNDeTqefTKef7FLrLxUiESz4XM96EH5/ocpPSlE4lPtsscykKo45Rts5MqyGy67PfryIymnA227LLFXrn0jigJF03llIJt1o/ZWG34eWLeqBh6EBw8Ceryv9joC4Z/WWB5/07d2vz4WXN/7qtuT/vU09qrXjFGH5QKknl8zStP42qirFtMkQwo1Zf60hCILUXbOw6itEw0ilC/sFiSCM9bfdk1u1ZsvjT8Pn04lkkf6xAX9J91aU5gngODT1EvSrd9F4w28BEA7pJ5/ytbRg1H6QElT4MjMRtG6f85Zv6ACAoHXBvyigtbZXN7jxBPYsAIaBtnb68ek0bgza4u6seVFFhZzzWu2BQyrv/KnKJop3QBGRIK1UkQJfpYQvvP5X97bc/Sj1rC7RZKtZajtdEhi1P51zJhLutP4K4ZD8dGGPkKieeJ6UKQr4i+0Qi/hS0JB9brgy/dni9N8+QGUUJXjDmDBwaOlc83UQjYjbb0Ovnshm3Wj9TVMlUxWLF9ZPPleZBrT09swlLaXwBe2GptU/nChb22FZJRcPlJR7c6SYeinqapFxZdZfawoF8ejvw1VRCvTQThZEXv4AZBgql/b3G1Bz50+Qs8mdl++8UAfIN/z8+HQ6+SSXBr5SoiKGOa/rP/9P8qPPw0cf5Kvrp5wseX3yAgmh7HRo2Ahpp9JvvEulNmC9FAAwBBJJHHSAmDbFpRVfpRAOYdkKddd98Pt1MpV6/9PYqScYgSC0RAm+Fzu9akDlIoeNTn6ywF62CqFACRUHRCnccsyhV08xbTJ2actzd1h/y0Q8oWbNRjYLIoqEc18sa7ruNjIsaI8//R2/I61givq7bzVqeiKTLSHmXX8CEMFxxIzpGDbUpRN+APgDetbsf25YUYrC4dwni7RF0cOP6twF9tINiJ2cr7rWHFQXf/YV8pfMzWN3A5C3/medQT84wb3WPxbVzzyvn3vxGyMelKJgMDV3vm/EwNDw/cqBgRINBlwMQN76HzJKXDbJ1SMePv5M3/8QgtsYXwEQJd98L3L8WF/vmrIIiEswGBCutv69e4vLJ7n0MNUafj/Wb1T3P9RRUdm2S8znU61tDdNmykRCGJb355GUYDDg1hOACFKKa6dj8CCXZn6IIIT69b1YuWqHN120pmBQrlqTW7eu4ocnaZnzfEao5IIBVwKQt/7nnkknuXWuv1SIRvQf/ozX3trJTRelKBzKfrAA0UB09LiuX3XBwYDXADAE4kmM/r6YeolbBztLxKL67Xf0Y3/YpcmeWlMwkHzzPf+oYaHB+5RFQFw6wYBw3abETA61fcRll0K5spFGKQSDWP2Vnv04LF8n+vVNo/nKWzJf/sPwh136TyvLYEC47iIVQUybhJ49kLVd91PLbzTKZtWs2YgnYO3yiAel4PfLTS2NV/xEpTMQpvcDYiFKok3ITRbIEIgn6Pyz6fhj3DvXPxzSsx/D/A86Pd9KawQDzvLVuZaWipNO/I6JbhwMlCUAhoF4AoeNFpMvcukm9/x0t5fm6P9+BrHo7vwulaZwKPv+p9QjGv3+mLIIiF0fDLgDACGQzaK2RtwwA5YJpVxnfvIbjZYs1b95AJa1R9+e35d8493goSMCA4YoO+1xBoigFVlWeMxBbS/8n06k3HawC7dElkKIaZPRowo5V1p/n4W2NjVrNmwHxp4s6urYT9E0/We5xjXCF/L+oi53BwMuOAEMgUSCJp5Dxx6FuCsn/ADw+dQ9D2DR4l3Ke+7CrDi1cXN60dLK038AAqC9XSBzczDQ3QAYBtoTNO4wmnQBkin3Zv2ffhYvvNKpjUY7CQZCIXvJSicRrzj+eOVkOBgoSwDy1r+uTtww4+vRUeTGdre/f6QffLSLf2cde+8+MuqqI6MO3f6Icw4GPA6A1gDEDddgr75uvOSe32i0foO6425kc4X4hZHPl3zj3eDYA/z9Byo743kGXNgm1H0A5K3/RefT0eNcav2JQKTuvAerv0IoWJAj2xTI5pLv/D128rFGNAbpcDBQHgDkrf+R4+ji85FIurfd7fEn8dbfEIsWasGE1hTwq+YNmeUrK0+b0HHn09sMuCwY6A4AhEAmi3714vprYOSH+JEba15vzNW/+yOiBX5LKUXhkP35MpnLVIw/VjtpcDDgZQAIUAqGEDdcg771LrX+oRBWrdZ33gsiFOEal1IUDqbnfWgOqAmPPMj7FWI3BQNFB8AQSKTokol05Fg3Wv/8RqNsVt1+NzZuLOBc/21lmcnX3w0dfbC/vr+2M94+B9wTDIhusP7jj6B/c+t8Kw34/fqR32HFyi7eaLQL4OlMpvHynzibN5Hp93yFmISQdrzPdVcExx+mW9thGl4HQAik0xjQnyZdiKwrLwdKiVhEv/Cyfr0wG412OlY6EraXrWqccQtIAATNdwY8Y4GIoBRMU9wwA3W1brT+UiESxsIv9L0Portc6df7jjSp2JHjlZPiYMArAAiBVIouvYDGjXGp9fdZaG1X/3UXkonunHKsFIWCqbfft4b1C39vf8/fn+z2YKAoABgG4nE6djxNPAcJt7a7WZa6+z4sXY6wCzo0hZF8873wsWN8NfWeHyjUvZUBUZR3fxqDBtKlF+RHZ7pzvpV+6hnM/xBRF2xW1Bo+S8UTjZfPlG2twvB5/P5ktwYDBT4BOqy/JW6cgZreyOXcZ/0lolG893f90BOuePf/yyAJ+WVDrrGx4uQJWtoeHyjUfcFAgQEQAskUTb2IxhzaYf3d8zLLwxkIoHmduuNuSMddcCpFkXD2o891wIyOPcLz1bHuCgYKCYAQiMfppOPp/LORTMI0QYAQbvkAME0oqe74DRoatjPc0w0MBAOpufN9+w0KDRvh/YC4O4KBgu0II0LOpv796OYbYFmQ7uv11wqBgH7ij/rFV1ARc+lSdUGwHREO7f38E4HBA2QuRcLwMANQiqxAMZeOFXJJnlKoiCEYhF2UleW79x1u2gzT3VN6DAPxhH//fQY8+xj5Le31lTNaStNf2frqnMYLZlAkrAtshAq8JVJKN97zwjeyn+7PsZBp6s1bYuec0nfWHSqXgNfvT+YZaL79zpZfP1zoDcSFD4JNE4bh3k9JZBiVokgo+8ECxELRQ8d6PyAuYjBQIlsiWVojEEi9+V5g1LCg5yfsFvHOAAOAEhqwA62Sc+dHJhxlVveEzIEEVwYYgHI6BCxLt7SmFy6uPH0ChOHt+5PFqQwwAKXGQCjgLFttt26pPNH7E3aLEAwwAKUmpSkcysz/RPSKRQ4eozLxDjC8+pGSDDN06Ki25+boRBKmWVJpUFahYkRNttPvqQdihx2rkCJ4OClEGo6JitYPXm04e3qXeyCTH6eSNEJCaK2brr41eer7Wsvt7Kj02j9ZiWDQqO2t1jTB15WlGz4BSlaCYDuIJ0EEaJSB90Ms0uVlez4BSvmBME3qWVUOD//Xx4Dq8mQoA1DaXkg7kn8MXtwUz2IxACwWA8BiMQAsFgPAYjEALBYDwGIxACwWA8BiMQAsFgPAYjEALBYDwGIxACwWA8BiMQAsFgPAYjEALBYDwGIxACwWA8BiMQAsBoDFYgBYLAaAxWIAWCwGgMViAFgsBoDFYgBYLAaAxWIAWCwGgMViAFgsBoDFYgBYLAaAxWIAWCwGgMViAFgsBoDFYgBYLAaAxWIAWCwGgMVykf4/glPspi4rk3MAAAAASUVORK5CYII=";

  // packages/plugin/src/client/managed-model-directory.ts
  var record = (value) => value && typeof value == "object" ? value : {}, ManagedModelDirectory = class {
    constructor(sessionId, agentId, call, projection) {
      this.sessionId = sessionId;
      this.agentId = agentId;
      this.call = call;
      this.projection = projection;
      this.unsubscribe = projection.subscribe(() => this.sync()), this.sync();
    }
    state = { current: null, routable: null, groups: [], failures: [], status: "idle", pending: null, error: null };
    listeners = /* @__PURE__ */ new Set();
    flight;
    generation = 0;
    disposed = !1;
    unsubscribe;
    store = { getSnapshot: () => this.state, subscribe: (listener) => (this.listeners.add(listener), () => {
      this.listeners.delete(listener);
    }) };
    publish(patch) {
      if (!this.disposed) {
        this.state = { ...this.state, ...patch };
        for (let listener of this.listeners) listener();
      }
    }
    sync() {
      let current = record(this.projection.getSnapshot()).next ?? this.state.current;
      this.publish({ current, routable: current === null || this.state.status === "idle" || this.state.status === "loading" ? null : this.state.groups.some((group) => group.id === current.provider && group.models.some((model) => model.id === current.model)) });
    }
    load() {
      if (this.flight) return this.flight;
      let generation = this.generation;
      this.publish({ status: "loading", error: null });
      let flight = this.call("managedAgent.models", { sessionId: this.sessionId }).then((value) => {
        if (this.disposed || generation !== this.generation) return this.state;
        let catalog = value;
        return this.publish({ groups: catalog.groups.filter((group) => group.id === this.agentId), current: catalog.current ?? null, failures: [], status: "ready" }), this.sync(), this.state;
      }).catch((error) => {
        throw generation === this.generation && this.publish({ status: "error", error: error instanceof Error ? error.message : String(error) }), error;
      }).finally(() => {
        this.flight === flight && (this.flight = void 0);
      });
      return this.flight = flight, flight;
    }
    async select(selection) {
      let generation = this.generation;
      this.publish({ status: "selecting", pending: selection, error: null });
      try {
        return await this.call("managedAgent.selectModel", { sessionId: this.sessionId, ...selection }), generation === this.generation && this.publish({ current: selection, pending: null, status: "ready", routable: !0 }), { ok: !0, value: void 0 };
      } catch (error) {
        let message = error instanceof Error ? error.message : String(error);
        return generation === this.generation && this.publish({ pending: null, status: "error", error: message }), { ok: !1, error: { code: "managed-agent/model-selection", message } };
      }
    }
    resetConnected() {
      ++this.generation, this.flight = void 0, this.publish({ current: null, groups: [], failures: [], pending: null, status: "idle", error: null, routable: null });
    }
    dispose() {
      this.disposed = !0, ++this.generation, this.unsubscribe(), this.listeners.clear();
    }
  };
  function installManagedModelDirectories({ resolver, sessions, call, subscribeReset, agentId }) {
    let original = resolver.directoryFor, live = /* @__PURE__ */ new Set(), byBinding = /* @__PURE__ */ new WeakMap(), wrapped = function(sessionId) {
      let binding = sessions.binding(sessionId), identity = record(binding?.session.projections.faceOf("managedAgent").getSnapshot()), id = typeof identity.agentId == "string" ? identity.agentId : agentId?.(sessionId);
      if (!binding || !id || id === "dsh" || id === "deepseek") return original.call(resolver, sessionId);
      let directory = byBinding.get(binding);
      if (!directory) {
        directory = new ManagedModelDirectory(sessionId, id, call, binding.session.projections.faceOf("modelSelection")), byBinding.set(binding, directory), live.add(directory);
        let owned = directory;
        sessions.scope(sessionId)?.effect(() => () => {
          owned.dispose(), live.delete(owned), byBinding.delete(binding);
        }, "xagent: scoped model directory");
      }
      return directory;
    };
    resolver.directoryFor = wrapped;
    let unsubscribeReset = subscribeReset?.(() => {
      for (let directory of live) directory.resetConnected();
    });
    return () => {
      unsubscribeReset?.(), resolver.directoryFor === wrapped && (resolver.directoryFor = original);
      for (let directory of live) directory.dispose();
      live.clear();
    };
  }

  // packages/plugin/src/client/browser-login.ts
  function createBrowserLogin(React) {
    return function(props) {
      let [flow, setFlow] = React.useState(void 0), [copyStatus, setCopyStatus] = React.useState(""), [busy, setBusy] = React.useState(!1), [error, setError] = React.useState(void 0), run = React.useRef(0), prefix = props.hostOnly ? "host.browser." : "account.browser.", callbacks = React.useRef(props);
      callbacks.current = props, React.useEffect(() => (run.current++, setFlow(void 0), setBusy(!1), setError(void 0), () => {
        run.current++;
      }), [props.serverUrl, props.disabled, prefix]), React.useEffect(() => {
        if (!flow) return;
        let active = !0, timer, delay = 2e3, finished = !1, poll = async () => {
          try {
            if (Date.now() >= flow.expiresAt) throw Error(props.t("browserLoginExpired"));
            let result = await props.control(prefix + "poll", { requestId: flow.requestId });
            if (!active) return;
            if (result.status === "complete") {
              finished = !0, await callbacks.current.onComplete(), active && setFlow(void 0);
              return;
            }
            if (result.status !== "pending") {
              setError(props.t("browserLoginExpired")), setFlow(void 0);
              return;
            }
            setError(void 0), delay = 2e3;
          } catch (reason2) {
            if (!active) return;
            if (setError(reason2 instanceof Error ? reason2.message : String(reason2)), delay = Math.min(delay * 2, 3e4), finished || Date.now() >= flow.expiresAt) {
              setFlow(void 0);
              return;
            }
          }
          active && (timer = setTimeout(() => void poll(), delay));
        };
        return timer = setTimeout(() => void poll(), 2e3), () => {
          active = !1, clearTimeout(timer), finished || props.control(prefix + "cancel", { requestId: flow.requestId }).catch(() => {
          });
        };
      }, [flow, prefix]);
      let start = async () => {
        if (busy || flow || props.disabled) return;
        let generation = ++run.current;
        setBusy(!0), setError(void 0), setCopyStatus("");
        try {
          let result = await props.control(prefix + "start", {});
          if (generation !== run.current) {
            props.control(prefix + "cancel", { requestId: result.requestId }).catch(() => {
            });
            return;
          }
          let url = new URL(result.loginUrl);
          if (url.protocol !== "https:" && url.protocol !== "http:")
            throw props.control(prefix + "cancel", { requestId: result.requestId }).catch(() => {
            }), Error(props.t("browserLoginExpired"));
          setFlow(result), window.open(url.href, "_blank", "noopener,noreferrer");
        } catch (reason2) {
          generation === run.current && setError(reason2 instanceof Error ? reason2.message : String(reason2));
        } finally {
          generation === run.current && setBusy(!1);
        }
      }, h = React.createElement;
      return h(
        "div",
        { className: "xcodexRemoteBrowserLogin" },
        props.welcome && h(
          "svg",
          { viewBox: "0 0 220 88", width: 204, fill: "none", stroke: "currentColor", strokeWidth: 1.7, "aria-hidden": !0 },
          h("path", { d: "M64 28 Q110 -8 163 26", strokeDasharray: "1 6", strokeLinecap: "round" }),
          h("rect", { x: 12, y: 33, width: 84, height: 46, rx: 4 }),
          h("path", { d: "M3 79h102l-5 5H8Z" }),
          h("rect", { x: 161, y: 25, width: 32, height: 59, rx: 5 }),
          h("path", { d: "M172 30h10m-12 49h14" })
        ),
        flow ? h(
          React.Fragment,
          null,
          h("strong", { role: "status" }, props.t("browserLoginWaiting")),
          h(
            "div",
            { className: "xaLoginActions" },
            h("a", { href: flow.loginUrl, target: "_blank", rel: "noopener noreferrer" }, props.t("browserReopen")),
            h("button", { type: "button", onClick: () => {
              setError(void 0), setFlow(void 0);
            } }, props.t("browserLoginCancel"))
          ),
          h(
            "details",
            null,
            h("summary", null, props.t("browserHelp")),
            h("button", { type: "button", onClick: async () => {
              try {
                await navigator.clipboard.writeText(flow.loginUrl), setCopyStatus(props.t("loginCopied"));
              } catch {
                setCopyStatus(props.t("loginCopyFailed"));
              }
            } }, props.t("copyLoginLink")),
            h("span", { role: "status" }, copyStatus)
          )
        ) : h(
          React.Fragment,
          null,
          props.welcome && h("h1", null, props.t("linkDevices")),
          props.welcome && h("p", null, props.t("linkDevicesHint")),
          h(
            "button",
            { type: "button", className: "xaPrimary", disabled: busy || props.disabled, onClick: () => void start() },
            props.t(busy ? "signingIn" : "browserLoginOpen")
          )
        ),
        error && h("p", { role: "alert", className: "xcodexRemoteError" }, error)
      );
    };
  }

  // packages/plugin/src/client/device-roster.ts
  function isPhone(platform) {
    return platform.toLowerCase().startsWith("dsh-app");
  }
  function groupAccountDevices(devices, localDeviceIds) {
    let localIds = new Set(localDeviceIds), groups = /* @__PURE__ */ new Map();
    for (let device of devices) {
      let local = localIds.has(device.deviceId), key = local ? "local" : isPhone(device.platform) ? `phone:${device.deviceId}` : `computer:${device.platform}:${device.name}`, group = groups.get(key);
      if (group === void 0) {
        groups.set(key, { key, name: device.name, platform: device.platform, online: device.online, ...device.lastSeenAt === void 0 ? {} : { lastSeenAt: device.lastSeenAt }, local, deviceIds: [device.deviceId] });
        continue;
      }
      local && device.role === "host" && (group.name = device.name), group.online = group.online || device.online, device.lastSeenAt !== void 0 && (group.lastSeenAt === void 0 || device.lastSeenAt > group.lastSeenAt) && (group.lastSeenAt = device.lastSeenAt), group.deviceIds.push(device.deviceId);
    }
    return [...groups.values()];
  }

  // packages/plugin/src/client/presentation.ts
  var defaultPreferredTransports = ["lan", "p2p", "turn", "relay"];
  function normalizedPreferredTransports(value) {
    return value === void 0 || value.length === 0 ? [...defaultPreferredTransports] : [...value];
  }
  function formatLocalTime(value) {
    let date = new Date(value);
    return Number.isNaN(date.getTime()) ? "\u2014" : date.toLocaleString();
  }
  function formatByteSize(value) {
    if (value < 1024) return `${value.toLocaleString()} B`;
    let units = ["KiB", "MiB", "GiB"], amount = value, unit = "B";
    for (let nextUnit of units)
      if (amount /= 1024, unit = nextUnit, amount < 1024) break;
    return `${amount.toLocaleString(void 0, { maximumFractionDigits: 1 })} ${unit}`;
  }
  function formatBitrate(value) {
    let units = ["bit/s", "Kbit/s", "Mbit/s", "Gbit/s"], amount = value, unitIndex = 0;
    for (; amount >= 1e3 && unitIndex < units.length - 1; )
      amount /= 1e3, unitIndex += 1;
    return `${amount.toLocaleString(void 0, { maximumFractionDigits: 1 })} ${units[unitIndex]}`;
  }
  function shortDeviceId(value) {
    return value.length <= 14 ? value : `${value.slice(0, 8)}\u2026${value.slice(-4)}`;
  }
  function transportLabel(value, t) {
    return t(value === "lan" ? "remoteNetworkLan" : value === "p2p" ? "remoteNetworkP2p" : value === "turn" ? "remoteNetworkTurn" : "remoteNetworkRelay");
  }
  function transportDiagnosticLabel(value) {
    return value === "lan" ? "LAN" : value === "p2p" ? "P2P" : value === "turn" ? "TURN" : "Relay";
  }
  function transportProgressCopy(value) {
    return value === "lan" ? { label: "remoteProgressProbeLan", detail: "remoteProgressProbeLanDetail" } : value === "p2p" ? { label: "remoteProgressProbeP2p", detail: "remoteProgressProbeP2pDetail" } : value === "turn" ? { label: "remoteProgressProbeTurn", detail: "remoteProgressProbeTurnDetail" } : { label: "remoteProgressProbeRelay", detail: "remoteProgressProbeRelayDetail" };
  }
  function statusTransportPreference(status) {
    if (status?.transport === "LAN") return "lan";
    if (status?.transport === "P2P") return "p2p";
    if (status?.transport === "TURN") return "turn";
    if (status?.transport === "Relay") return "relay";
  }
  function connectedProgress(status) {
    let activeTransport = statusTransportPreference(status);
    if (activeTransport !== void 0)
      return {
        label: "remoteProgressReady",
        detail: "remoteProgressReadyDetail",
        percent: 100,
        transports: normalizedPreferredTransports(status?.preferredTransports),
        activeTransports: [activeTransport],
        routeVerb: "using"
      };
  }
  function loadingProgressPercent(elapsedMs) {
    return elapsedMs >= 6800 ? 96 : elapsedMs >= 3800 ? 93 : elapsedMs >= 1600 ? 89 : 84;
  }
  function observedConnectionProgress(status, targetDeviceId, preferredTransports, connectedStep, connectedAt) {
    let transports = normalizedPreferredTransports(status.preferredTransports ?? preferredTransports), connection = status.connectionProgress;
    if (connection?.targetDeviceId === targetDeviceId) {
      if (connection.phase === "checking-host")
        return { label: "remoteProgressCheckingHost", detail: "remoteProgressCheckingHostDetail", percent: 12 };
      if (connection.phase === "authorizing-peer")
        return { label: "remoteProgressAuthorizingPeer", detail: "remoteProgressAuthorizingPeerDetail", percent: 30 };
      let activeTransports = connection.activeTransports?.filter((transport) => transports.includes(transport)) ?? [];
      if (connection.phase === "probing") {
        let activeIndex = Math.max(0, ...activeTransports.map((transport) => transports.indexOf(transport)));
        return {
          ...activeTransports.length === 1 ? transportProgressCopy(activeTransports[0]) : { label: "remoteProgressOpeningChannel", detail: "remoteProgressOpeningChannelDetail" },
          percent: Math.min(76, 42 + activeIndex * 10),
          transports,
          activeTransports,
          routeVerb: "trying"
        };
      }
      return {
        ...connectedStep,
        percent: loadingProgressPercent(connectedAt === void 0 ? 0 : Date.now() - connectedAt),
        transports,
        activeTransports,
        routeVerb: "using"
      };
    }
    if (status.connectedTargetDeviceId !== targetDeviceId) return;
    let activeTransport = statusTransportPreference(status);
    return {
      ...connectedStep,
      percent: loadingProgressPercent(connectedAt === void 0 ? 0 : Date.now() - connectedAt),
      transports,
      ...activeTransport === void 0 ? {} : { activeTransports: [activeTransport], routeVerb: "using" }
    };
  }
  function connectionErrorMessage(code, t) {
    return t(code === "ACCOUNT_AUTH_REQUIRED" || code === "AUTH_REQUIRED" ? "hostSignInHint" : code === "AUTH_INVALID" || code === "TOKEN_EXPIRED" ? "connectionAuthorizationExpired" : code === "CONNECTION_REPLACED" ? "connectionReplaced" : code === "SERVER_CREDENTIALS_BUSY" ? "connectionCredentialsBusy" : code === "DEVICE_REVOKED" ? "connectionDeviceRevoked" : code === "DEVICE_OWNERSHIP_REQUIRED" ? "connectionOwnershipRequired" : code === "RATE_LIMITED" ? "connectionRateLimited" : code === "UNSUPPORTED_VERSION" ? "connectionVersionMismatch" : code === "INVALID_MESSAGE" ? "connectionInvalidResponse" : code === "CONNECTION_FAILED" ? "serverUnavailableError" : code === "SERVER_NOT_CONFIGURED" ? "connectionReachability" : "connectionUnexpected");
  }
  function connectionStatusLabel(status, t) {
    return status === void 0 ? t("checkingConnection") : status.online ? t("online") : status.error !== void 0 ? connectionErrorMessage(status.error, t) : status.reconnecting ? t(status.lastActiveAt === void 0 ? "connecting" : "serverUnavailableShort") : t("offline");
  }
  function connectionStatusClass(status) {
    return status?.online ? " isOnline" : status?.reconnecting ? " isReconnecting" : status === void 0 ? "" : " isOffline";
  }
  function startupErrorMessage(error, t) {
    return error.code === "IDENTITY_INVALID" ? t("identityCorrupted") : error.code === "SERVER_CREDENTIALS_INVALID" ? t("credentialsCorrupted") : error.code === "IDENTITY_LOCKED" ? t("identityLocked") : error.code === "STORAGE_CONFLICT" ? storageConflictMessage(error.message, t) : error.code === "SERVER_CREDENTIALS_BUSY" ? t("connectionCredentialsBusy") : error.message || t("remoteStartupFailed");
  }
  function storageConflictMessage(message, t) {
    let match = /^Remote storage ownership could not be verified; nothing was moved\. Inspect the legacy directory manually\. Unexpected entry "([A-Za-z0-9._-]{1,160})" was found\.$/.exec(message);
    return match === null ? t("storageConflict") : t("storageConflictEntry", { name: match[1] });
  }
  function messageOf(reason2, t) {
    if (typeof reason2 == "object" && reason2 !== null && "code" in reason2 && typeof reason2.code == "string") {
      if (reason2.code === "CONNECTION_FAILED") return t("serverUnavailableError");
      if (reason2.code === "IDENTITY_INVALID") return t("identityCorrupted");
      if (reason2.code === "SERVER_CREDENTIALS_INVALID") return t("credentialsCorrupted");
      if (reason2.code === "IDENTITY_LOCKED") return t("identityLocked");
      if (reason2.code === "STORAGE_CONFLICT") {
        let message = "message" in reason2 && typeof reason2.message == "string" ? reason2.message : "";
        return storageConflictMessage(message, t);
      }
      if (reason2.code === "SERVER_CREDENTIALS_BUSY") return t("connectionCredentialsBusy");
    }
    return reason2 instanceof Error ? reason2.message : String(reason2);
  }
  function formatPlatform(value) {
    let normalized = value.toLowerCase();
    return normalized === "darwin" || normalized === "macos" ? "macOS" : normalized === "win32" || normalized === "windows" ? "Windows" : normalized === "linux" ? "Linux" : normalized === "android" || normalized === "dsh-app-android" ? "Android" : normalized === "ios" || normalized === "dsh-app-ios" ? "iOS" : value;
  }
  function connectedClientModeLabel(mode, t) {
    return t(mode === "LAN" ? "remoteNetworkLan" : mode === "P2P" ? "remoteNetworkP2p" : mode === "TURN" ? "remoteNetworkTurn" : mode === "Relay" ? "remoteNetworkRelay" : "connected");
  }
  function displayRemoteAccount(account) {
    return account.replace(/^device:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i, "dsh-device:$1");
  }

  // packages/plugin/src/client/device-management.ts
  function createDeviceManagement(React) {
    return function(props) {
      let [menu, setMenu] = React.useState(null), [devices, setDevices] = React.useState(void 0), [error, setError] = React.useState(void 0), [renaming, setRenaming] = React.useState(void 0), [pendingAction, setPendingAction] = React.useState(void 0), [actionError, setActionError] = React.useState(void 0), [refreshing, setRefreshing] = React.useState(!1), describe = (reason2) => {
        let code = typeof reason2 == "object" && reason2 !== null && "code" in reason2 ? reason2.code : void 0;
        return typeof code == "string" ? connectionErrorMessage(code, props.t) : messageOf(reason2, props.t);
      }, load = React.useCallback(async () => {
        setRefreshing(!0);
        try {
          setDevices(await props.control("host.account.device.list")), setError(void 0);
        } catch (reason2) {
          setDevices(void 0), setError(describe(reason2));
        } finally {
          setRefreshing(!1);
        }
      }, [props.control]);
      React.useEffect(() => {
        load();
      }, [load]), React.useEffect(() => {
        let refresh = () => {
          load();
        }, onVisible = () => {
          document.visibilityState === "visible" && refresh();
        };
        return window.addEventListener("focus", refresh), document.addEventListener("visibilitychange", onVisible), () => {
          window.removeEventListener("focus", refresh), document.removeEventListener("visibilitychange", onVisible);
        };
      }, [load]);
      let groups = groupAccountDevices(devices ?? [], props.localDeviceIds ?? []), nameCounts = /* @__PURE__ */ new Map();
      for (let group of groups) nameCounts.set(group.name, (nameCounts.get(group.name) ?? 0) + 1);
      let displayName = (group) => (nameCounts.get(group.name) ?? 0) > 1 ? `${group.name}\uFF08\u2026${group.deviceIds[0].slice(-4)}\uFF09` : group.name, runAction = async (action) => {
        setRenaming(action.key), setActionError(void 0);
        let remaining = [...action.deviceIds];
        try {
          for (; remaining.length > 0; ) {
            let deviceId = remaining[0];
            action.kind === "rename" ? await props.control("host.account.device.rename", { deviceId, name: action.name }) : await props.control("host.account.device.remove", { deviceId }), remaining.shift();
          }
          setPendingAction(void 0), await load(), await props.onDevicesChanged?.();
        } catch (reason2) {
          setPendingAction({ ...action, deviceIds: remaining }), setActionError(props.t("deviceActionFailed", { error: describe(reason2) }));
        } finally {
          setRenaming(void 0);
        }
      }, renameDevice = (group) => {
        let name = window.prompt(props.t("renameDevicePrompt", { name: displayName(group) }), group.name);
        if (name === null || name.trim() === "" || name === group.name) return;
        let action = { kind: "rename", key: group.key, deviceIds: [...group.deviceIds], name: name.trim() };
        setPendingAction(action), runAction(action);
      }, removeDevice = (group) => {
        if (!window.confirm(props.t("removeDeviceConfirm", { name: displayName(group) }))) return;
        let action = { kind: "remove", key: group.key, deviceIds: [...group.deviceIds] };
        setPendingAction(action), runAction(action);
      };
      return React.createElement(
        "section",
        { className: "xcodexRemoteDeviceManagement", "aria-label": props.t("deviceManagement") },
        React.createElement(
          "h3",
          null,
          props.t("deviceManagement"),
          React.createElement("button", { type: "button", className: "xcodexRemoteDeviceRefresh", disabled: refreshing, onClick: () => void load() }, props.t("refreshDevices"))
        ),
        React.createElement(
          "ul",
          { className: "xcodexRemoteDeviceList" },
          groups.map((group) => {
            let h = React.createElement, phone = isPhone(group.platform), identity = h(
              "div",
              { className: "xcodexRemoteDeviceIdentity" },
              h(
                "svg",
                { width: 21, height: 21, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.5, "aria-hidden": !0 },
                h("path", { d: phone ? "M6 2h12v20H6z M10 19h4" : "M3 4h18v13H3z M1 20h22" })
              ),
              h("div", null, h("strong", null, displayName(group)), " ", h("small", null, group.local ? props.t("thisDevice") : formatPlatform(group.platform))),
              h(
                "span",
                { className: "xaDeviceStatus" },
                h("span", { className: "xcodexRemoteDeviceDot" + (group.online ? " isOnline" : "") }),
                props.t(group.online ? "online" : "offline")
              ),
              !group.online && group.lastSeenAt && group.lastSeenAt > 0 ? h("small", null, props.t("lastActive", { time: formatLocalTime(group.lastSeenAt) })) : null
            ), pending = pendingAction?.key === group.key ? pendingAction : void 0, inFlight = pending !== void 0 && renaming === group.key, failed = pending !== void 0 && renaming !== group.key, locked = props.busy || renaming !== void 0, actions = group.local ? null : h(
              "div",
              {
                className: "xcodexRemoteDeviceActions",
                onBlur: (event) => {
                  event.currentTarget.contains(event.relatedTarget) || setMenu(null);
                },
                onKeyDown: (event) => {
                  event.key === "Escape" && (setMenu(null), event.currentTarget.querySelector("[aria-expanded]")?.focus());
                }
              },
              !phone && group.online && props.onConnect && h("button", {
                type: "button",
                disabled: locked,
                onClick: () => void props.onConnect?.(group.deviceIds)
              }, props.t("connectComputer") + " \u2192"),
              inFlight ? h("span", { role: "status" }, "\u2026") : failed ? h("button", { type: "button", disabled: locked, onClick: () => void runAction(pending) }, props.t("deviceActionRetry")) : h("button", {
                type: "button",
                disabled: locked,
                "aria-expanded": menu === group.key,
                "aria-label": props.t("deviceManagement") + " \xB7 " + displayName(group),
                onClick: () => setMenu(menu === group.key ? null : group.key)
              }, "\u2022\u2022\u2022"),
              menu === group.key && h(
                "div",
                { className: "xaDeviceMenu" },
                h("button", { type: "button", disabled: locked, onClick: () => {
                  setMenu(null), renameDevice(group);
                } }, props.t("rename")),
                h("button", { type: "button", disabled: locked, className: "isDanger", onClick: () => {
                  setMenu(null), removeDevice(group);
                } }, props.t("removeDevice"))
              )
            ), rowError = failed && actionError !== void 0 ? React.createElement("li", { key: `error-${group.key}`, className: "xcodexRemoteError", role: "alert", style: { padding: "8px 14px", margin: 0 } }, actionError) : null;
            return [React.createElement("li", { key: group.key, className: "xcodexRemoteDeviceRow" }, identity, actions), rowError];
          }).flat(),
          devices === void 0 && error === void 0 ? React.createElement("li", { className: "xcodexRemoteDeviceEmpty" }, props.t("deviceListLoading")) : null,
          error !== void 0 ? React.createElement("li", { className: "xcodexRemoteDeviceEmpty", role: "alert" }, error) : null,
          devices !== void 0 && error === void 0 && groups.length === 0 ? React.createElement("li", { className: "xcodexRemoteDeviceEmpty" }, props.t("noDevices")) : null
        )
      );
    };
  }

  // packages/plugin/src/version-compare.ts
  var VERSION_PATTERN = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;
  function parseVersion(value) {
    let match = VERSION_PATTERN.exec(value.trim().replace(/^v/, ""));
    if (match !== null)
      return {
        core: [Number(match[1]), Number(match[2]), Number(match[3])],
        prerelease: match[4] === void 0 ? [] : match[4].split(".")
      };
  }
  function comparePrerelease(left, right) {
    if (left.length === 0 && right.length === 0) return 0;
    if (left.length === 0) return 1;
    if (right.length === 0) return -1;
    for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
      let part = left[index], other = right[index];
      if (part === void 0) return -1;
      if (other === void 0) return 1;
      if (part === other) continue;
      let partNumeric = /^\d+$/.test(part), otherNumeric = /^\d+$/.test(other);
      return partNumeric && otherNumeric ? Math.sign(Number(part) - Number(other)) : partNumeric ? -1 : otherNumeric ? 1 : part < other ? -1 : 1;
    }
    return 0;
  }
  function compareVersions(left, right) {
    let parsedLeft = parseVersion(left), parsedRight = parseVersion(right);
    if (parsedLeft === void 0 || parsedRight === void 0) return 0;
    for (let index = 0; index < 3; index += 1)
      if (parsedLeft.core[index] !== parsedRight.core[index])
        return Math.sign(parsedLeft.core[index] - parsedRight.core[index]);
    return comparePrerelease(parsedLeft.prerelease, parsedRight.prerelease);
  }

  // packages/plugin/src/client/panel.ts
  var reason = (e) => e instanceof Error ? e.message : String(e), badge = (id) => ["claude", "claude-code"].includes(id) ? "CC" : id === "dsh" ? "DSH" : id === "codex" ? "Codex" : id;
  function createXagentPanel(React, call, feed, t, chinese) {
    let h = React.createElement, l = (zh2, en2) => chinese ? zh2 : en2, Login = createBrowserLogin(React), DeviceManagement = createDeviceManagement(React), errorBox = (error) => error ? h("p", { role: "alert", className: "xaError" }, error) : null, button = (label, click, disabled = !1, className = "") => h("button", { type: "button", onClick: click, disabled, className }, label), back = (label, click) => button("\u2039  " + label, click, !1, "xaBack"), icon = (phone = !1) => h(
      "svg",
      { viewBox: "0 0 24 24", width: 25, height: 25, fill: "none", stroke: "currentColor", strokeWidth: 1.6, "aria-hidden": !0 },
      h("rect", phone ? { x: 6, y: 2, width: 12, height: 20, rx: 2 } : { x: 2, y: 3, width: 20, height: 14, rx: 2 }),
      h("path", { d: phone ? "M10 19h4" : "M12 17v4m-5 0h10" })
    ), state = (online, label) => h("small", { className: "xaState", "data-online": online }, label ?? t(online ? "online" : "offline")), retry = (action) => button(l("\u91CD\u8BD5", "Retry"), action);
    function useRead(read, deps) {
      let [data, setData] = React.useState(void 0), [error, setError] = React.useState(""), [version, setVersion] = React.useState(0);
      return React.useEffect(() => {
        let active = !0;
        return setError(""), setData(void 0), read().then((value) => {
          active && setData(value);
        }, (e) => {
          active && setError(reason(e));
        }), () => {
          active = !1;
        };
      }, [...deps, version]), { data, error, reload: () => setVersion((n) => n + 1) };
    }
    function Chat({ host, workspace, session }) {
      let target = { hostId: host.deviceId, workspaceId: workspace.workspaceId, sessionId: session.sessionId }, models = useRead(() => call("panel.models", target), []), [history, setHistory] = React.useState([]), [cursor, setCursor] = React.useState(null), [loaded, setLoaded] = React.useState(!1), [draft, setDraft] = React.useState(""), [error, setError] = React.useState(""), [historyError, setHistoryError] = React.useState(""), [refresh, setRefresh] = React.useState(0), [busy, setBusy] = React.useState(!1), [paging, setPaging] = React.useState(!1), [chosen, setChosen] = React.useState(void 0), sending = React.useRef(!1), attempt = React.useRef(null), firstPage = React.useRef(!0), merge = (messages) => setHistory((old) => [...new Map([...old, ...messages].map((m) => [m.seq, m])).values()].sort((a, b) => a.seq - b.seq));
      React.useEffect(() => {
        let active = !0, timer, load = async () => {
          try {
            let page = await call("panel.history", target);
            if (!active) return;
            merge(page.messages), firstPage.current && (setCursor(page.cursor), firstPage.current = !1), setLoaded(!0), setHistoryError(""), timer = setTimeout(() => {
              active && load();
            }, 5e3);
          } catch (e) {
            active && setHistoryError(reason(e));
          }
        };
        return load(), () => {
          active = !1, clearTimeout(timer);
        };
      }, [refresh]);
      let reconnect = async () => {
        if (!busy) {
          setBusy(!0), setError("");
          try {
            await call("panel.reconnect", { hostId: host.deviceId }), setChosen(void 0), models.reload(), setRefresh((n) => n + 1);
          } catch (e) {
            setHistoryError(reason(e));
          } finally {
            setBusy(!1);
          }
        }
      }, older = async () => {
        if (!(!cursor || paging)) {
          setPaging(!0);
          try {
            let page = await call("panel.history", { ...target, cursor });
            merge(page.messages), setCursor(page.cursor);
          } catch (e) {
            setError(reason(e));
          } finally {
            setPaging(!1);
          }
        }
      }, send = async () => {
        let text = draft.trim();
        if (!(!text || sending.current)) {
          sending.current = !0, setBusy(!0), setError(""), attempt.current?.text !== text && (attempt.current = { text, requestId: crypto.randomUUID() });
          try {
            await call("panel.send", { ...target, ...attempt.current }), attempt.current = null, setDraft(""), setRefresh((n) => n + 1);
          } catch (e) {
            setError(reason(e));
          } finally {
            sending.current = !1, setBusy(!1);
          }
        }
      }, select = async (value) => {
        if (!value) return;
        let [provider, model] = JSON.parse(value);
        setBusy(!0), setError("");
        try {
          let result = await call("panel.selectModel", { ...target, provider, model });
          setChosen(result.selected);
        } catch (e) {
          setError(reason(e));
        } finally {
          setBusy(!1);
        }
      }, selected = chosen ?? models.data?.current;
      return h(
        "section",
        { className: "xaChat" },
        h("h2", null, session.title || l("\u672A\u547D\u540D\u5BF9\u8BDD", "Untitled conversation")),
        h(
          "div",
          { className: "xaTranscript" },
          cursor && button(l("\u52A0\u8F7D\u66F4\u65E9\u7684\u6D88\u606F", "Earlier messages"), () => void older(), paging),
          !loaded && !historyError && h("p", null, l("\u8BFB\u53D6\u5BF9\u8BDD\u4E2D\u2026", "Loading conversation\u2026")),
          loaded && !history.length && h("p", null, l("\u8FD8\u6CA1\u6709\u6D88\u606F", "No messages yet")),
          ...history.map((m) => h("article", { key: m.seq, "data-role": m.role }, h("small", null, m.role === "user" ? l("\u6211", "You") : m.role === "tool" ? l("\u5DE5\u5177", "Tool") : badge(session.agent)), h("p", null, m.text))),
          errorBox(historyError),
          historyError && button(l("\u91CD\u65B0\u8FDE\u63A5\u8FD9\u53F0\u7535\u8111", "Reconnect to this computer"), () => void reconnect(), busy)
        ),
        errorBox(error),
        h(
          "div",
          { className: "xaComposer" },
          h("textarea", {
            value: draft,
            disabled: busy,
            placeholder: l("\u7EE7\u7EED\u8FD9\u6BB5\u5BF9\u8BDD\u2026", "Continue this conversation\u2026"),
            "aria-label": l("\u6D88\u606F", "Message"),
            onChange: (e) => setDraft(e.target.value)
          }),
          h(
            "div",
            { className: "xaRow" },
            h("small", null, host.name + " \xB7 " + badge(session.agent)),
            h(
              "select",
              {
                "aria-label": l("\u8FDC\u7A0B\u6A21\u578B", "Remote model"),
                disabled: busy || !models.data?.groups.length,
                value: selected ? JSON.stringify([selected.provider, selected.model]) : "",
                onChange: (e) => void select(e.target.value)
              },
              h("option", { value: "" }, models.error ? l("\u6A21\u578B\u8BFB\u53D6\u5931\u8D25", "Model lookup failed") : models.data ? l("\u9009\u62E9\u6A21\u578B", "Choose model") : l("\u8BFB\u53D6\u6A21\u578B\u4E2D\u2026", "Loading models\u2026")),
              ...(models.data?.groups ?? []).map((g) => h("optgroup", { key: g.id, label: g.name }, ...g.models.map((m) => h("option", { key: m.id, value: JSON.stringify([g.id, m.id]) }, m.name))))
            ),
            models.error && retry(models.reload),
            button(l("\u53D1\u9001", "Send"), () => void send(), busy || !loaded || !draft.trim() || !!historyError, "xaPrimary")
          ),
          errorBox(models.error)
        )
      );
    }
    function Tree({ host, open, selected }) {
      let catalog = useRead(() => call("panel.catalog", { hostId: host.deviceId }), []), [adding, setAdding] = React.useState(!1), [path, setPath] = React.useState(""), [busy, setBusy] = React.useState(!1), [error, setError] = React.useState(""), create = async () => {
        setBusy(!0), setError("");
        try {
          await call("panel.createWorkspace", { hostId: host.deviceId, path: path.trim() }), setAdding(!1), catalog.reload();
        } catch (e) {
          setError(reason(e));
        } finally {
          setBusy(!1);
        }
      };
      return h(
        "section",
        { className: "xaCard xaTree" },
        h("header", { className: "xaRow" }, icon(), h("h2", null, host.name), state(!catalog.error && host.online)),
        h("div", { className: "xaRow" }, h("h3", null, l("\u5DE5\u4F5C\u533A", "Workspaces")), button(l("\u5237\u65B0", "Refresh"), catalog.reload, busy || !catalog.data), button(l("\uFF0B \u65B0\u5EFA\u5DE5\u4F5C\u533A", "+ Workspace"), () => setAdding(!adding), busy || !catalog.data)),
        adding && h(
          "form",
          { onSubmit: (e) => {
            e.preventDefault(), path.trim() && !busy && create();
          } },
          h("input", { value: path, autoFocus: !0, placeholder: l("\u8FDC\u7A0B\u7535\u8111\u4E0A\u7684\u7EDD\u5BF9\u8DEF\u5F84", "Absolute path on remote computer"), "aria-label": l("\u5DE5\u4F5C\u76EE\u5F55", "Working directory"), onChange: (e) => setPath(e.target.value) }),
          h("button", { disabled: busy || !path.trim() }, l("\u521B\u5EFA", "Create"))
        ),
        errorBox(error),
        catalog.error && h("div", null, h("strong", null, l("\u65E0\u6CD5\u8FDE\u63A5\u8FD9\u53F0\u7535\u8111", "Unable to reach this computer")), errorBox(catalog.error), retry(catalog.reload)),
        !catalog.data && !catalog.error && h("p", null, l("\u6B63\u5728\u8BFB\u53D6\u8FDC\u7A0B\u5DE5\u4F5C\u533A\u2026", "Loading remote workspaces\u2026")),
        catalog.data?.length === 0 && h("p", null, l("\u8FD9\u53F0\u7535\u8111\u8FD8\u6CA1\u6709\u5DE5\u4F5C\u533A", "No workspaces on this computer")),
        ...(catalog.data ?? []).map((w, i) => h(
          "details",
          { key: w.workspaceId, open: selected ? w.sessions.some((s) => s.sessionId === selected) : i === 0 || void 0 },
          h("summary", { title: w.path }, w.title, h("small", null, String(w.sessions.length))),
          !w.sessions.length && h("p", null, l("\u8FD9\u4E2A\u5DE5\u4F5C\u533A\u8FD8\u6CA1\u6709\u5BF9\u8BDD", "No conversations in this workspace")),
          ...w.sessions.map((s) => h(
            "button",
            { type: "button", className: "xaSession", key: s.sessionId, "aria-current": selected === s.sessionId ? "page" : void 0, onClick: () => open(w, s) },
            h("span", null, s.title || l("\u672A\u547D\u540D\u5BF9\u8BDD", "Untitled conversation")),
            h("small", { "data-agent": s.agent }, badge(s.agent))
          ))
        ))
      );
    }
    function Devices({ onBack, localId, targets }) {
      let devices = useRead(() => call("devices"), []), hosts = devices.data?.filter((d) => d.deviceId !== localId) ?? [], [id, setId] = React.useState(""), matches = hosts.filter((d) => targets.includes(d.deviceId)), host = id ? hosts.find((d) => d.deviceId === id) : targets.length ? matches.length === 1 ? matches[0] : void 0 : hosts.find((d) => d.online) ?? hosts[0], [chat, setChat] = React.useState(null), tree = host?.online ? h(Tree, {
        key: host.deviceId,
        host,
        selected: chat?.s.sessionId,
        open: (w, s) => setChat({ host, w, s })
      }) : null;
      return chat ? h(
        React.Fragment,
        null,
        back(chat.host.name + " / " + chat.w.title, () => setChat(null)),
        h("div", { className: "xaConversation" }, tree, h(Chat, { key: chat.s.sessionId, host: chat.host, workspace: chat.w, session: chat.s }))
      ) : h(
        React.Fragment,
        null,
        back("Xagent", onBack),
        h("h1", null, l("\u8FDE\u63A5\u5176\u4ED6\u7535\u8111", "Connect to a computer")),
        h(
          "div",
          { className: "xaSplit" },
          h(
            "nav",
            { className: "xaCard xaHosts" },
            h("div", { className: "xaRow" }, h("h3", null, l("\u8BBE\u5907", "Devices")), button(l("\u5237\u65B0", "Refresh"), devices.reload)),
            errorBox(devices.error),
            !hosts.length && !devices.error && h("p", null, devices.data ? l("\u6CA1\u6709\u5176\u4ED6\u7535\u8111", "No other computers") : l("\u6B63\u5728\u67E5\u627E\u8BBE\u5907\u2026", "Finding devices\u2026")),
            ...hosts.map((d) => h("button", { type: "button", key: d.deviceId, "aria-pressed": host?.deviceId === d.deviceId, onClick: () => setId(d.deviceId) }, icon(), h("span", null, d.name, state(d.online))))
          ),
          !host && hosts.length > 0 && h("p", null, l("\u8BF7\u91CD\u65B0\u9009\u62E9\u7535\u8111", "Select a computer again")),
          host && (host.online ? tree : h("section", { className: "xaCard" }, h("h2", null, host.name), state(!1), h("p", null, l("\u8BF7\u786E\u8BA4\u8FDC\u7A0B\u7535\u8111\u5DF2\u5F00\u673A\u5E76\u767B\u5F55 Xagent\u3002", "Check that the computer is on and signed in to Xagent.")), retry(devices.reload)))
        )
      );
    }
    function PhoneNotificationSettings({ control, t: t2, rosterVersion = 0 }) {
      let [preference, setPreference] = React.useState(void 0), [phones, setPhones] = React.useState([]), [loadError, setLoadError] = React.useState(""), [draft, setDraft] = React.useState(void 0), [saveError, setSaveError] = React.useState(""), [saving, setSaving] = React.useState(!1), load = React.useCallback(() => {
        setLoadError(""), setSaveError(""), Promise.all([
          control("host.notification.preferences.get"),
          control("host.account.device.list")
        ]).then(([pref, devices]) => {
          setPreference(pref), setDraft(pref), setPhones(devices.filter((d) => isPhone(d.platform)));
        }).catch((e) => setLoadError(reason(e)));
      }, [control]);
      React.useEffect(() => {
        load();
      }, [load]);
      let [refreshing, setRefreshing] = React.useState(!1), refreshRoster = React.useCallback(async () => {
        try {
          let roster = (await control("host.account.device.list")).filter((d) => isPhone(d.platform));
          setPhones(roster), setDraft((prev) => prev && { ...prev, devices: prev.devices.filter((d) => roster.some((p) => p.deviceId === d.deviceId)) });
          return;
        } catch (e) {
          return reason(e);
        }
      }, [control]), loadedRosterVersion = React.useRef(rosterVersion);
      React.useEffect(() => {
        loadedRosterVersion.current !== rosterVersion && (loadedRosterVersion.current = rosterVersion, refreshRoster());
      }, [rosterVersion, refreshRoster]), React.useEffect(() => {
        let refresh = () => {
          refreshRoster();
        }, onVisible = () => {
          document.visibilityState === "visible" && refresh();
        };
        return window.addEventListener("focus", refresh), document.addEventListener("visibilitychange", onVisible), () => {
          window.removeEventListener("focus", refresh), document.removeEventListener("visibilitychange", onVisible);
        };
      }, [refreshRoster]);
      let refreshPhones = async () => {
        if (!(saving || refreshing)) {
          setRefreshing(!0), setSaveError("");
          try {
            let failure = await refreshRoster();
            failure !== void 0 && setSaveError(failure);
          } finally {
            setRefreshing(!1);
          }
        }
      }, set = (patch) => setDraft((prev) => prev && { ...prev, ...typeof patch == "function" ? patch(prev) : patch }), togglePhone = (deviceId) => set((prev) => ({ devices: prev.devices.map((d) => d.deviceId).includes(deviceId) ? prev.devices.filter((d) => d.deviceId !== deviceId) : [...prev.devices, { deviceId, platform: phones.find((p) => p.deviceId === deviceId)?.platform === "dsh-app-android" ? "android" : "ios" }] })), save = async () => {
        if (!(!draft || saving)) {
          setSaving(!0), setSaveError("");
          try {
            let updated = await control("host.notification.preferences.set", {
              enabled: draft.enabled,
              deviceIds: draft.devices.map((d) => d.deviceId),
              events: draft.events
            });
            setPreference(updated), setDraft(updated), load();
          } catch (e) {
            setSaveError(t2(reason(e) === "MEMBERSHIP_REQUIRED" ? "phoneNotificationsIneligible" : "phoneNotificationsSaveFailed", { error: reason(e) }));
          } finally {
            setSaving(!1);
          }
        }
      };
      if (loadError && !preference) return h("section", { className: "xaCard" }, h("h3", null, t2("phoneNotifications")), errorBox(loadError), retry(load));
      if (!draft) return h("p", { role: "status" }, t2("loadingSettings"));
      let events = [
        { key: "approval", label: t2("phoneNotificationsEventApproval") },
        { key: "question", label: t2("phoneNotificationsEventQuestion") },
        { key: "done", label: t2("phoneNotificationsEventDone") },
        { key: "failed", label: t2("phoneNotificationsEventFailed") }
      ], clean = JSON.stringify(draft) === JSON.stringify(preference);
      return h(
        "section",
        { className: "xaPreferences" },
        h(
          "label",
          { className: "xaRow" },
          h("h2", null, t2("phoneNotificationsTitle")),
          h("span", { className: "xaSwitch" }, h("input", {
            type: "checkbox",
            role: "switch",
            checked: draft.enabled,
            disabled: saving,
            onChange: (e) => set({ enabled: e.target.checked })
          }))
        ),
        h("p", null, t2("phoneNotificationsHint")),
        draft.enabled && h(
          React.Fragment,
          null,
          h(
            "div",
            { className: "xaPhoneListHead" },
            h("h3", null, t2("phoneNotificationsChoose")),
            button(t2("refreshDevices"), () => void refreshPhones(), refreshing || saving, "xaLink")
          ),
          phones.length ? phones.map((phone) => h(
            "label",
            { key: phone.deviceId, className: "xaCheck" },
            h("input", { type: "checkbox", checked: draft.devices.some((d) => d.deviceId === phone.deviceId), disabled: saving, onChange: () => togglePhone(phone.deviceId) }),
            icon(!0),
            phone.name,
            h("small", null, "\u2026" + phone.deviceId.slice(-4)),
            preference?.devices.find((d) => d.deviceId === phone.deviceId)?.pushReady === !1 && h("small", null, t2("phoneNotificationsNotReady"))
          )) : h("p", null, t2("phoneNotificationsNone")),
          h("h3", null, l("\u901A\u77E5\u4E8B\u4EF6", "Events")),
          events.map((e) => h(
            "label",
            { key: e.key, className: "xaCheck" },
            e.label,
            h("input", {
              type: "checkbox",
              checked: draft.events[e.key],
              disabled: saving,
              onChange: () => set((prev) => ({ events: { ...prev.events, [e.key]: !prev.events[e.key] } }))
            })
          ))
        ),
        errorBox(saveError || loadError),
        h(
          "footer",
          null,
          button(l("\u53D6\u6D88", "Cancel"), () => {
            setDraft(preference && { ...preference, devices: preference.devices.filter((d) => phones.some((p) => p.deviceId === d.deviceId)) }), setSaveError("");
          }, saving || refreshing || clean),
          button(t2("phoneNotificationsSave"), () => void save(), saving || refreshing || clean, "xaPrimary")
        )
      );
    }
    return function() {
      let [status, setStatus] = React.useState(void 0);
      React.useEffect(() => feed.subscribe(setStatus), []);
      let info = useRead(() => call("settings.get"), [status?.serverUrl, status?.deviceId, status?.host?.account, status?.host?.authorized]), [remote, setRemote] = React.useState(null), [tab, setTab] = React.useState("devices"), [rosterVersion, setRosterVersion] = React.useState(0), [busy, setBusy] = React.useState(!1), [error, setError] = React.useState(""), invoke = async (action, payload) => {
        setError(""), setBusy(!0);
        try {
          await call(action, payload), action === "settings.logout" && setTab("devices"), setStatus(await call("status")), info.reload();
        } catch (e) {
          setError(reason(e));
        } finally {
          setBusy(!1);
        }
      }, enterDevices = async (targets = []) => {
        setError(""), setBusy(!0);
        try {
          !info.data?.associations?.client && info.data?.associations?.host && await call("settings.role.set", { role: "client" }), setRemote(targets);
        } catch (e) {
          setError(reason(e));
        } finally {
          setBusy(!1);
        }
      }, account = info.data?.associations?.client ?? info.data?.associations?.host ?? info.data?.association, name = status?.deviceName || info.data?.deviceName || l("\u672C\u673A", "This computer"), clients = status?.host?.connectedClients ?? [], loading = !info.data || !status, selfUpdatePhase = status?.selfUpdate?.phase ?? "idle", updateInfo = status?.update, localUpdateAvailable = updateInfo !== void 0 && compareVersions(updateInfo.currentVersion, updateInfo.latestVersion) < 0, [updateBusy, setUpdateBusy] = React.useState(!1), selfUpdateActive = selfUpdatePhase !== "idle" && selfUpdatePhase !== "failed", onUpdateClick = async () => {
        if (!(updateBusy || selfUpdateActive)) {
          if (localUpdateAvailable) {
            let latest = updateInfo?.latestVersion ?? "";
            if (!window.confirm(l(`\u66F4\u65B0\u5230 ${latest}\uFF1F\uFF08\u5F53\u524D ${updateInfo?.currentVersion ?? ""}\uFF09`, `Update to ${latest}? (current ${updateInfo?.currentVersion ?? ""})`))) return;
            setUpdateBusy(!0);
            try {
              await call("update.start", { version: latest }), setStatus(await call("status"));
            } catch {
            } finally {
              setUpdateBusy(!1);
            }
            return;
          }
          setUpdateBusy(!0);
          try {
            await call("update.check"), setStatus(await call("status"));
          } catch {
          } finally {
            setUpdateBusy(!1);
          }
        }
      }, updateButton = (() => {
        if (selfUpdatePhase === "downloading" || selfUpdatePhase === "verifying" || selfUpdatePhase === "installing") return button(l("\u5B89\u88C5\u4E2D\u2026", "Installing\u2026"), () => {
        }, !0, "xaLink");
        if (selfUpdatePhase === "awaiting_restart") return button(l("\u91CD\u542F\u540E\u751F\u6548", "Restart to apply"), () => {
        }, !0, "xaLink");
        if (selfUpdatePhase === "active") return button(l("\u5DF2\u66F4\u65B0", "Updated"), () => {
        }, !0, "xaLink");
        if (status?.selfUpdate === void 0) return localUpdateAvailable ? h("a", { className: "xaLink", href: "https://github.com/XAgent-Xcoder/Xagent/releases", target: "_blank", rel: "noreferrer" }, l("\u6709\u65B0\u7248\u672C", "Update available")) : null;
        if (selfUpdatePhase === "failed") {
          let reason2 = status?.selfUpdate?.failure;
          return button(l("\u66F4\u65B0\u5931\u8D25", "Update failed") + (reason2 === void 0 ? "" : ` (${reason2})`), () => void onUpdateClick(), updateBusy);
        }
        return localUpdateAvailable ? button(l("\u66F4\u65B0", "Update"), () => void onUpdateClick(), updateBusy) : button(updateInfo !== void 0 ? l("\u5DF2\u662F\u6700\u65B0\u7248", "Up to date") : l("\u68C0\u67E5\u66F4\u65B0", "Check for updates"), () => void onUpdateClick(), updateBusy);
      })(), brand = h("header", { className: "xaBrand" }, h("img", { src: brandIcon, alt: "", width: 32, height: 32 }), "Xagent"), guide = h(
        "details",
        { className: "xaGuide" },
        h("summary", null, l("\u624B\u673A\u8FDE\u63A5\u6307\u5357", "Connect a phone")),
        h("p", null, l("\u5728\u624B\u673A\u4E0A\u767B\u5F55\u540C\u4E00\u8D26\u53F7\uFF0C\u9009\u62E9\u300C" + name + "\u300D\u5373\u53EF\u8FDE\u63A5\u3002", "Sign in on your phone and select " + name + "."))
      ), tabs = [["devices", l("\u8BBE\u5907", "Devices")], ["notifications", t("phoneNotifications")], ["settings", t("settings")]];
      return h("main", { className: "xaPanel" }, h(
        "div",
        { className: "xaContent" },
        loading ? h("div", null, info.error ? errorBox(info.error) : l("\u6B63\u5728\u8BFB\u53D6\u8BBE\u5907\u4FE1\u606F\u2026", "Loading device\u2026"), info.error && retry(info.reload)) : status.startupError || status.controlUnavailable ? h("section", { className: "xaCard" }, errorBox(status.startupError?.message || t("remoteControlUnavailable")), retry(() => void invoke("settings.startup.retry"))) : !account && !status.host?.account ? h(
          "section",
          { className: "xaWelcome" },
          brand,
          h(Login, { t, welcome: !0, control: call, serverUrl: status.serverUrl, hostOnly: status.host?.pairingHostOnly === !0, onComplete: info.reload }),
          h("small", null, name, " \xB7 ", l("\u672A\u767B\u5F55", "Signed out"))
        ) : remote ? h(Devices, { targets: remote, localId: status.host?.deviceId ?? status.deviceId, onBack: () => setRemote(null) }) : h(
          "div",
          { className: "xaHome" },
          h(
            "div",
            { className: "xaRow" },
            brand,
            !status.host?.pairingHostOnly && button(l("\u8FDE\u63A5\u5176\u4ED6\u7535\u8111 \u2197", "Connect to a computer \u2197"), () => void enterDevices(), busy, "xaPrimary")
          ),
          h("nav", null, tabs.map(([key, label]) => h("button", { type: "button", key, "aria-pressed": tab === key, onClick: () => setTab(key) }, label))),
          errorBox(error),
          h(
            "section",
            { hidden: tab !== "devices" },
            h(
              "div",
              { className: "xaRow xaMachine" },
              icon(),
              h("h2", null, name),
              state(!!status.host?.online),
              status.hostAuthorizationAvailable && h(
                "label",
                { className: "xaSwitch" },
                l("\u5141\u8BB8\u5176\u4ED6\u8BBE\u5907\u8FDE\u63A5", "Allow other devices to connect"),
                h("input", {
                  type: "checkbox",
                  role: "switch",
                  checked: !!status.host?.authorized,
                  disabled: busy,
                  onChange: (e) => void invoke("host.authorization.set", { enabled: e.target.checked })
                })
              )
            ),
            h("h3", null, l("\u5DF2\u8FDE\u63A5\u8BBE\u5907", "Connected devices") + " \xB7 " + clients.length),
            clients.length ? clients.map((d) => h("div", { className: "xaClient", key: d.deviceId }, icon(/android|ios|iphone|ipad/i.test(d.platform ?? "")), h("span", null, d.name), state(!0, d.mode ?? t("connected")))) : h("p", null, l("\u6682\u65E0\u8BBE\u5907\u8FDE\u63A5\u672C\u673A", "No devices connected")),
            h(DeviceManagement, {
              control: call,
              t,
              busy,
              localDeviceIds: [status.host?.deviceId, status.deviceId].filter((id) => !!id),
              onConnect: status.host?.pairingHostOnly ? void 0 : enterDevices,
              onDevicesChanged: () => setRosterVersion((v) => v + 1)
            }),
            h("footer", null, guide, updateButton)
          ),
          h("section", { hidden: tab !== "notifications" }, h(PhoneNotificationSettings, { control: call, t, rosterVersion })),
          h(
            "section",
            { hidden: tab !== "settings" },
            h(
              "div",
              { className: "xaRow xaMachine" },
              l("\u8D26\u53F7", "Account"),
              account?.account ?? status.host?.account ?? t("connected"),
              button(l("\u9000\u51FA\u767B\u5F55", "Sign out"), () => void invoke("settings.logout"), busy)
            ),
            h("div", { className: "xaRow xaMachine" }, t("serverUrl"), status.serverUrl),
            updateButton && h("div", { className: "xaRow xaMachine" }, l("\u63D2\u4EF6\u66F4\u65B0", "Plugin update"), updateInfo?.currentVersion, updateButton),
            status.mode === "remote" && button(l("\u9000\u51FA\u65E7\u7248\u8FDC\u7A0B\u6A21\u5F0F", "Leave remote desktop mode"), () => {
              call("mode.set", { mode: "local" }).then(() => window.location.reload(), (e) => setError(reason(e)));
            })
          )
        )
      ));
    };
  }

  // packages/plugin/src/client/chat-actions.ts
  function createChatActions(React, call, chinese) {
    return function({ sessionId }) {
      let [state, setState] = React.useState(void 0), [answers, setAnswers] = React.useState({}), [error, setError] = React.useState(""), [busy, setBusy] = React.useState(!1), [open, setOpen] = React.useState(!1), flight = React.useRef(!1), activeId = React.useRef(sessionId);
      activeId.current = sessionId, React.useEffect(() => {
        let live = !0, pending = !1, unavailable = !1;
        setState(void 0), setAnswers({}), setOpen(!1), setError(""), setBusy(!1);
        let refresh = async () => {
          if (!(pending || unavailable)) {
            pending = !0;
            try {
              let value = await call("managedAgent.chatState", { sessionId });
              live && setState(value);
            } catch (reason2) {
              live && (setState(void 0), unavailable = String(reason2).includes("MANAGED_SESSION_NOT_FOUND"));
            } finally {
              pending = !1;
            }
          }
        };
        refresh();
        let timer = setInterval(() => {
          refresh();
        }, 1e3);
        return () => {
          live = !1, clearInterval(timer);
        };
      }, [sessionId]);
      let question = state?.questions[0];
      React.useEffect(() => {
        setAnswers({}), setError("");
      }, [question?.requestId]);
      let queueWaiting = !!state?.queue.some((item) => item.state === "queued"), uncertain = !!state?.queue.some((item) => ["unknown", "dispatching"].includes(item.state));
      if (!question && !(state?.paused && queueWaiting) && !uncertain) return null;
      let run = async (endpoint, values) => {
        if (!flight.current) {
          flight.current = !0, setBusy(!0), setError("");
          try {
            await call(endpoint, { sessionId, ...values });
            let value = await call("managedAgent.chatState", { sessionId });
            activeId.current === sessionId && (setState(value), setAnswers({}));
          } catch (reason2) {
            activeId.current === sessionId && setError(reason2 instanceof Error ? reason2.message : String(reason2));
          } finally {
            flight.current = !1, activeId.current === sessionId && setBusy(!1);
          }
        }
      };
      return React.createElement(
        "div",
        { className: "xcodexChatActions", style: { position: "relative" } },
        React.createElement("button", { type: "button", onClick: () => setOpen((value) => !value) }, question ? chinese ? "\u9700\u8981\u4F60\u56DE\u7B54" : "Answer Agent" : chinese ? "\u5F85\u53D1\u9001\u6D88\u606F" : "Pending messages"),
        open ? React.createElement(
          "div",
          { role: "dialog", "aria-label": chinese ? "\u5BF9\u8BDD\u5F85\u529E" : "Conversation actions", style: { position: "absolute", right: 0, top: "100%", zIndex: 100, width: "min(360px, 85vw)", maxHeight: "65vh", overflowY: "auto", padding: 16, background: "var(--background, #242424)", color: "var(--foreground, #eee)", border: "1px solid #777", borderRadius: 8 } },
          question ? React.createElement(
            "form",
            { key: question.requestId, onSubmit: (event) => {
              event.preventDefault(), run("managedAgent.answerQuestion", { requestId: question.requestId, answers });
            } },
            ...question.questions.map((item) => React.createElement(
              "fieldset",
              { key: item.id, disabled: busy },
              React.createElement("legend", null, item.question),
              ...(item.options ?? []).map((option) => React.createElement(
                "label",
                { key: option.label, style: { display: "block" } },
                React.createElement("input", { type: item.multiSelect ? "checkbox" : "radio", name: item.id, checked: (answers[item.id] ?? []).includes(option.label), onChange: () => setAnswers((previous) => ({ ...previous, [item.id]: item.multiSelect ? (previous[item.id] ?? []).includes(option.label) ? previous[item.id].filter((value) => value !== option.label) : [...previous[item.id] ?? [], option.label] : [option.label] })) }),
                option.label
              )),
              React.createElement("input", { type: item.isSecret ? "password" : "text", "aria-label": item.question, placeholder: chinese ? "\u8F93\u5165\u56DE\u7B54\u6216\u8865\u5145" : "Enter an answer", value: (answers[item.id] ?? []).filter((value) => !item.options?.some((option) => option.label === value)).join(", "), onChange: (event) => setAnswers((previous) => ({ ...previous, [item.id]: [event.target.value] })) })
            )),
            React.createElement("button", { type: "submit", disabled: busy || question.questions.some((item) => !answers[item.id]?.some((value) => value.trim())) }, chinese ? "\u63D0\u4EA4\u56DE\u7B54" : "Submit answer")
          ) : null,
          uncertain ? React.createElement("p", null, chinese ? "\u4E0A\u4E00\u6761\u6D88\u606F\u7684\u6267\u884C\u7ED3\u679C\u5F85\u786E\u8BA4\uFF0C\u540E\u7EED\u961F\u5217\u5DF2\u6682\u505C\uFF0C\u907F\u514D\u91CD\u590D\u6267\u884C\u3002" : "A previous delivery is uncertain. The queue is paused to prevent duplicate execution.") : null,
          state?.paused && queueWaiting && !uncertain ? React.createElement("button", { type: "button", disabled: busy, onClick: () => {
            run("managedAgent.resumeQueue", {});
          } }, chinese ? "\u7EE7\u7EED\u53D1\u9001\u6392\u961F\u6D88\u606F" : "Resume queued messages") : null,
          error ? React.createElement("p", { role: "alert" }, error) : null,
          React.createElement("button", { type: "button", onClick: () => setOpen(!1) }, chinese ? "\u6536\u8D77" : "Close")
        ) : null
      );
    };
  }

  // packages/plugin/src/client/icons.ts
  var deepSeekWorkspaceIcon = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAMAAACdt4HsAAAACVBMVEUAAADy8vXx8fUsA3vyAAAAAXRSTlMAQObYZgAAAOxJREFUWMPtlsEOwyAMQxP+/6OnTZMGxHGcot3wDYgfhkJbs6urprzveGtu9d1NgEdto8w93GuA7zPS2RFg7ynsCOAokbtAmLr2YaeKgJ6fxpT8jCAC0qSqPyNoO5DXdvyouj4ClFAdYaDxK09uiBDCIYBf6CxLesnR0uF2pG+JmhCqrUb0AOvjjoQaYDTCEAAgMg5grhAeAQIB+/M15IcKlnUIp4CkTCd0AKb4zVsRSJVGYEVzT0agK107IMGMEurvromEpaX4wzk/IKw378kq4LafED6Oowxfk7AP2q8W16EdM3p29Eyvrv6vF0WIBfBziKyCAAAAAElFTkSuQmCC", gptWorkspaceIcon = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAMAAACdt4HsAAAAclBMVEX////v7+++wMf////s7O3k5OTExcrX2Ny6vMTv8PPW19yXmqRqboJmaHd3eoaqrLPs7fGMjpfb3eKlpq1eYXOxs7pWWWd+gY5HSVdRVGVub3k+QU74+Pg4OkcvMT1ISlUoKjUiIy4fICueoKkaGyUSFB21Bp+qAAAAAXRSTlMAQObYZgAABChJREFUWMPtl916qjoQhlsdEwIECEgMYCBxx/u/xT1DrFUL1LO1DtY8LSLJvPnmB4gfH//sr7TPDfvdebf/xXZbkE/4zZ0MVhGHd9zJDsv+7F3//Z69tT5wljAu3tXw+TIlzXKJlhflYmJ+5uF5WpWhb54X+C/zZCmT2wJA4dJZwus0UYjIGqWyMhVbEp4yKNRRqlv0opW5PJLJ4rFJXvP4JKDRMqturBZjkMVJFYjR6iHQDQDI4+k2k51wZbWrqwp4mR/1CVYATyko9TFGxBUqL5IvMbXSWt0T8bkGgFLqgqZBI/Uxbx5UAxLaNcCNLBpttM7wbCc1pmJOpWAsDtey68UaQMyrFgb9uxLPjqg3+nGluyKN0XUdWw0BJ0NvTFFqgzpr9J+Dh4w0Ga1qkqBNswagxdRgFPAbgHRQG5jumGWyMxrTIaRRa4AzFs0YrNMXgI4MJWnsKYFhGNMnIh/mBOPsV8CZBFjN9w8ArowxnZzDr5IcvxTaKpxJCVsoI3SWysz1UM4AqQdzlCgho1IKrK+x1mKFzisANtgEU8E7GwHDgOqxe4w9tnM166wbaA2xBMBLrTWcAGYGdCiYVUJUrMCF+7l6gklrW1RwPi8ByjuActANqhKzVWoYrFGcCFzbDgNaBrTWpncFQMcI2DfWoAiDqRCiHcYM/ZdCEKkZqfR8spj4F0CiJjv2gHL6URNoCQDaYacL6O1oFDO2eQDUFP7AKdCRdC4CRDZaNifbjA41l/uYb/SZMAFNTBGzY7sG4J2jTsJgToOzIzXF3HZqBpSOAGduXbkGEKV1OqVGqRJpRxtvwbSw5IqAiUJItwBCOT9R32FCGo3nCkAN3t0UTBRC6zDONcBeOee9pr4T+ASbnDOdc5OmtREwEEB5w8Wqgt4bOV5c7Lt9iiK8zdP/IsBbutUGX4gNwEVCqd3FUt/xYnRWt7BvPBYQjwjAGXa3ASguHVAZ/WXKlA3eZDX1wRegFsr7E2wAlB9xFbx/7MV70kFT8aqNgLL3F8nFBmA3hrn/IJHjKJOK2oj1WI4Z4FzwN/81AOhgYD6v2xbIvaZIurLC9AfvB1WLTYAoXejF1xeBL5cpBIyEbmxkZymIXwDQh1BAfOrhI1lfwtgz8tozF5T4ttf3+32AyxC6klwAgw/YVTHpoK82xYt3wLP/Bw4AAI4D7/01TLKXBj9NEz2wEuGiKpoy68S/FwCLMQAZ3gXhihaCa25vQo6RyToOz9PE6wYjJgGi1YnqZX8qMIK+TDlnargGzSv4NvFjlwXf/nfLLMrAB4O/Xl3BH0d+RIASFgDA8IYMIXgr2+cBsbDdPSwAAHjSZFmb3txETCKIxc0uWwI8rxsLJcTiVndNwyMgKljbbNN2/zcEAja2+4RgIDYN2Bu/WtAOaEodnu2dnzz/7I/Y/w/LaEcX/MdfAAAAAElFTkSuQmCC";

  // packages/plugin/src/client/managed-agent.ts
  var record2 = (value) => typeof value == "object" && value !== null ? value : {}, claudeIcon = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g stroke="#D97757" stroke-width="2.2"><path d="M12 1v22M1 12h22M4.2 4.2l15.6 15.6M4.2 19.8L19.8 4.2M7.8 1.8l8.4 20.4M1.8 7.8l20.4 8.4M1.8 16.2l20.4-8.4M7.8 22.2l8.4-20.4"/></g></svg>'), refreshIcon = (React) => React.createElement(
    "svg",
    {
      className: "xcodexManagedAgentReloadIcon",
      viewBox: "0 0 16 16",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 1.5,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": !0
    },
    React.createElement("path", { d: "M14.5 8A6.5 6.5 0 1 1 8 1.5c2.5 0 4.6 1.4 5.7 3.4" }),
    React.createElement("path", { d: "M13.9 1.4v3.5h-3.5" })
  ), spinner = (React) => React.createElement("span", { className: "xcodexManagedAgentSpinner", "aria-hidden": !0 });
  function agentGlyph(React, id) {
    return id === "codex" ? React.createElement("img", { className: "xcodexManagedAgentItemIcon", src: gptWorkspaceIcon, alt: "", width: 18, height: 18 }) : id === "claude" || id === "claude-code" ? React.createElement("img", { className: "xcodexManagedAgentItemIcon", src: claudeIcon, alt: "", width: 18, height: 18 }) : React.createElement("span", { className: "xcodexManagedAgentItemAvatar", "aria-hidden": !0 }, id.slice(0, 1).toUpperCase());
  }
  function createManagedAgentUi(React, ctx) {
    let catalog = /* @__PURE__ */ new Map(), created, dirty = !1, catalogFlight, catalogListeners = /* @__PURE__ */ new Set(), refreshCatalog = (invalidate = !1) => {
      if (catalogFlight) {
        dirty ||= invalidate;
        return;
      }
      catalogFlight = ctx.call("managedAgent/catalog", {}).then((value) => {
        let items = Array.isArray(value) ? value : record2(value).items;
        if (Array.isArray(items)) {
          catalog.clear();
          for (let item of items) {
            let entry = record2(item);
            typeof entry.sessionId == "string" && typeof entry.agentId == "string" && catalog.set(entry.sessionId, {
              agentId: entry.agentId,
              capabilities: record2(entry.capabilities),
              ...typeof entry.workspaceId == "string" ? { workspaceId: entry.workspaceId } : {}
            });
          }
          for (let listener of catalogListeners) listener();
        }
      }).catch(() => {
        catalog.clear();
        for (let listener of catalogListeners) listener();
      }).finally(() => {
        catalogFlight = void 0, dirty && (dirty = !1, refreshCatalog());
      });
    };
    function useSnapshots() {
      let [, update] = React.useState(0);
      React.useEffect(() => {
        let changed = () => update((value) => value + 1), a = ctx.sessions.list.subscribe(() => {
          changed(), refreshCatalog();
        });
        catalogListeners.add(changed), refreshCatalog();
        let b = ctx.workspaces.list.subscribe(changed);
        return () => {
          a(), b(), catalogListeners.delete(changed);
        };
      }, []);
    }
    function SessionLogo({ sessionId }) {
      if (useSnapshots(), !ctx.sessions.list.getSnapshot().byId?.[sessionId]) return null;
      let id = agentId(sessionId);
      if (!id || id === "dsh" || id === "deepseek") return null;
      let src = id === "codex" ? gptWorkspaceIcon : id === "claude" || id === "claude-code" ? claudeIcon : void 0;
      return src ? React.createElement("img", { src, alt: id, title: id, width: 16, height: 16, style: { flexShrink: 0 } }) : React.createElement("span", { title: id, "aria-label": id }, id.slice(0, 1).toUpperCase());
    }
    function agentId(sessionId) {
      let session = ctx.sessions.list.getSnapshot().byId?.[sessionId], projected = record2(session?.projections?.values?.managedAgent).agentId;
      return typeof projected == "string" ? projected : catalog.get(sessionId)?.agentId ?? (created?.sessionId === sessionId ? created.agentId : void 0);
    }
    function isManaged(sessionId) {
      let id = agentId(sessionId);
      return id !== void 0 && id !== "dsh" && id !== "deepseek";
    }
    function subscribeCatalog(listener) {
      catalogListeners.add(listener);
      let off = ctx.sessions.list.subscribe(listener);
      return refreshCatalog(), () => {
        off(), catalogListeners.delete(listener);
      };
    }
    async function imageLimits(sessionId, refresh = !1) {
      if (!isManaged(sessionId)) return;
      let session = ctx.sessions.list.getSnapshot().byId?.[sessionId], projected = record2(record2(session?.projections?.values?.managedAgent).capabilities), entry = catalog.get(sessionId), capabilities = entry && entry.agentId === agentId(sessionId) && typeof entry.capabilities.imagePrompts == "boolean" ? entry.capabilities : projected;
      if (refresh) {
        let id = agentId(sessionId), response = await ctx.call("managedAgent/agents", {}), items = Array.isArray(response) ? response : record2(response).items;
        if (agentId(sessionId) !== id || !Array.isArray(items)) return;
        capabilities = record2(record2(items.find((item) => record2(item).id === id)).capabilities);
      }
      if (capabilities.imagePrompts !== !0) return;
      let limits = record2(capabilities.imageLimits);
      if (!(typeof limits.maxImageBytes != "number" || typeof limits.maxImagesPerMessage != "number" || typeof limits.maxMessageImageBytes != "number" || !Array.isArray(limits.mediaTypes)))
        return {
          maxImageBytes: limits.maxImageBytes,
          maxImagesPerMessage: limits.maxImagesPerMessage,
          maxMessageImageBytes: limits.maxMessageImageBytes,
          mediaTypes: limits.mediaTypes.filter((type) => typeof type == "string")
        };
    }
    function NewSession({ wide }) {
      useSnapshots();
      let [agents, setAgents] = React.useState([]), [expanded, setExpanded] = React.useState(!1), [busy, setBusy] = React.useState(!1), [error, setError] = React.useState(void 0), [attempt, setAttempt] = React.useState(void 0), [loading, setLoading] = React.useState(!0), [reload, setReload] = React.useState(0), [chosenWorkspace, setChosenWorkspace] = React.useState(void 0), [profiles, setProfiles] = React.useState({}), mounted = React.useRef(!1), creating = React.useRef(!1), rootRef = React.useRef(null);
      React.useEffect(() => (mounted.current = !0, () => {
        mounted.current = !1;
      }), []), React.useEffect(() => {
        let active = !0;
        return setLoading(!0), setError(void 0), setAgents([]), ctx.call("managedAgent/agents", {}).then((value) => {
          let values = Array.isArray(value) ? value : record2(value).items;
          if (!Array.isArray(values)) throw new Error(ctx.chinese ? "Agent \u5217\u8868\u683C\u5F0F\u9519\u8BEF" : "Invalid Agent list");
          active && setAgents(values.flatMap((item) => {
            let agent = record2(item);
            return typeof agent.id == "string" && agent.available !== !1 ? [{ id: agent.id, label: typeof agent.name == "string" ? agent.name : agent.id, profiles: Array.isArray(agent.profiles) ? agent.profiles.flatMap((item2) => {
              let p = record2(item2);
              return typeof p.id == "string" && typeof p.label == "string" ? [{ id: p.id, label: p.label }] : [];
            }) : [] }] : [];
          }));
        }).catch((reason2) => {
          active && setError(reason2 instanceof Error ? reason2.message : String(reason2));
        }).finally(() => {
          active && setLoading(!1);
        }), () => {
          active = !1;
        };
      }, [reload]), React.useEffect(() => {
        if (!expanded || typeof document > "u") return;
        let onDown = (event) => {
          rootRef.current && !rootRef.current.contains(event.target) && setExpanded(!1);
        }, onKey = (event) => {
          event.key === "Escape" && setExpanded(!1);
        };
        return document.addEventListener("mousedown", onDown), document.addEventListener("keydown", onKey), () => {
          document.removeEventListener("mousedown", onDown), document.removeEventListener("keydown", onKey);
        };
      }, [expanded]);
      let current = Object.values(ctx.sessions.list.getSnapshot().byId ?? {}).find((item) => (item.retainedBy?.mainView ?? 0) > 0), workspaces = ctx.workspaces.list.getSnapshot().items, membership = current && workspaces.find((item) => item.sessionIds?.includes(current.id)), currentWorkspace = current && (membership?.workspaceId ?? catalog.get(current.id)?.workspaceId ?? (created?.sessionId === current.id ? created.workspaceId : void 0)), workspaceId = chosenWorkspace ?? currentWorkspace ?? (current ? void 0 : created?.workspaceId), workspace = workspaceId ? workspaces.find((item) => item.workspaceId === workspaceId) : workspaces.length === 1 ? workspaces[0] : void 0, create = async (agentId2) => {
        if (creating.current || !workspace || !ctx.workspaces.list.getSnapshot().items.some((item) => item.workspaceId === workspace.workspaceId)) return;
        creating.current = !0;
        let request = attempt?.workspaceId === workspace.workspaceId && attempt.agentId === agentId2 && (attempt.profileId ?? "host") === (profiles[agentId2] ?? "host") ? attempt : { workspaceId: workspace.workspaceId, agentId: agentId2, ...profiles[agentId2] && profiles[agentId2] !== "host" ? { profileId: profiles[agentId2] } : {}, operationId: crypto.randomUUID() };
        setAttempt(request), setBusy(!0), setError(void 0);
        try {
          let result = record2(await ctx.call("managedAgent/create", { request }));
          if (typeof result.sessionId != "string") throw new Error(ctx.chinese ? "\u521B\u5EFA\u4F1A\u8BDD\u5931\u8D25" : "Session creation failed");
          if (await ctx.sessions.refresh?.(), !mounted.current || !ctx.workspaces.list.getSnapshot().items.some((item) => item.workspaceId === request.workspaceId)) return;
          created = { sessionId: result.sessionId, workspaceId: request.workspaceId, agentId: agentId2 }, refreshCatalog(!0), ctx.open(result.sessionId), setAttempt(void 0), setChosenWorkspace(void 0), setExpanded(!1);
        } catch (reason2) {
          setError(reason2 instanceof Error ? reason2.message : String(reason2));
        } finally {
          creating.current = !1, mounted.current && setBusy(!1);
        }
      }, workspacePath = workspace?.path ?? workspace?.title ?? workspace?.workspaceId;
      return React.createElement(
        "div",
        { className: "xcodexManagedAgentCreate", ref: rootRef },
        React.createElement("button", {
          className: "xcodexManagedAgentButton",
          type: "button",
          "aria-expanded": expanded,
          "aria-haspopup": "menu",
          disabled: busy,
          title: ctx.chinese ? "\u9009\u62E9 Agent \u5E76\u65B0\u5EFA\u5BF9\u8BDD" : "Choose an Agent and create a session",
          onClick: () => {
            expanded || refreshCatalog(), setExpanded((value) => !value);
          }
        }, wide === !1 ? "+" : ctx.chinese ? "\uFF0B \u65B0\u5EFA Agent \u5BF9\u8BDD" : "+ New Agent session"),
        expanded ? React.createElement(
          "div",
          { role: "menu", className: "xcodexManagedAgentMenu" },
          React.createElement(
            "div",
            { className: "xcodexManagedAgentField" },
            React.createElement("span", { className: "xcodexManagedAgentFieldLabel", id: "xcodexManagedAgentWorkspaceLabel" }, ctx.chinese ? "\u5DE5\u4F5C\u533A" : "Workspace"),
            React.createElement(
              "select",
              {
                className: "xcodexManagedAgentSelect",
                "aria-labelledby": "xcodexManagedAgentWorkspaceLabel",
                value: workspace?.workspaceId ?? "",
                disabled: busy,
                title: workspacePath,
                onChange: (event) => setChosenWorkspace(event.target.value || void 0)
              },
              React.createElement("option", { value: "" }, ctx.chinese ? "\u8BF7\u9009\u62E9\u5DE5\u4F5C\u533A" : "Choose workspace"),
              ...workspaces.map((item) => React.createElement("option", { key: item.workspaceId, value: item.workspaceId }, item.title || item.path || item.workspaceId))
            )
          ),
          workspace ? null : React.createElement(
            "div",
            { className: "xcodexManagedAgentStatus", role: "status" },
            workspaces.length ? ctx.chinese ? "\u8BF7\u5148\u9009\u62E9\u5DE5\u4F5C\u533A" : "Choose a workspace first" : ctx.chinese ? "\u8BF7\u5148\u6253\u5F00\u5DE5\u4F5C\u533A" : "Open a workspace first"
          ),
          loading ? React.createElement("div", { className: "xcodexManagedAgentStatus", role: "status" }, spinner(React), ctx.chinese ? "\u6B63\u5728\u52A0\u8F7D Agent\u2026" : "Loading Agents\u2026") : null,
          !loading && !agents.length && !error ? React.createElement("div", { className: "xcodexManagedAgentEmpty" }, ctx.chinese ? "\u6CA1\u6709\u53EF\u7528 Agent\uFF0C\u8BF7\u68C0\u67E5\u63D2\u4EF6\u914D\u7F6E\u540E\u91CD\u8BD5" : "No Agents available. Check plugin configuration and retry.") : null,
          ...agents.filter((agent) => (agent.profiles?.length ?? 0) > 1).map((agent) => React.createElement(
            "div",
            { className: "xcodexManagedAgentField", key: `profile:${agent.id}` },
            React.createElement("span", { className: "xcodexManagedAgentFieldLabel" }, `${agent.label} ${ctx.chinese ? "\u914D\u7F6E" : "profile"}`),
            React.createElement(
              "select",
              {
                className: "xcodexManagedAgentSelect",
                value: profiles[agent.id] ?? "host",
                disabled: busy,
                onChange: (event) => setProfiles((previous) => ({ ...previous, [agent.id]: event.target.value }))
              },
              ...agent.profiles.map((profile) => React.createElement("option", { key: profile.id, value: profile.id }, profile.id === "host" ? ctx.chinese ? "\u672C\u673A\u5F53\u524D\u914D\u7F6E" : "Computer configuration" : profile.label))
            )
          )),
          agents.length ? React.createElement(
            "div",
            { className: "xcodexManagedAgentList" },
            ...agents.map((agent) => {
              let creatingThis = busy && attempt?.agentId === agent.id;
              return React.createElement(
                "button",
                {
                  className: "xcodexManagedAgentItem",
                  key: agent.id,
                  type: "button",
                  role: "menuitem",
                  disabled: busy || !workspace,
                  title: workspace ? void 0 : ctx.chinese ? "\u8BF7\u5148\u9009\u62E9\u5DE5\u4F5C\u533A" : "Choose a workspace first",
                  onClick: () => {
                    create(agent.id);
                  }
                },
                agentGlyph(React, agent.id),
                agent.label,
                creatingThis ? spinner(React) : React.createElement("span", { className: "xcodexManagedAgentItemHint", "aria-hidden": !0 }, "+")
              );
            })
          ) : null,
          error ? React.createElement("div", { className: "xcodexManagedAgentError", role: "alert" }, error) : null,
          React.createElement(
            "div",
            { className: "xcodexManagedAgentFooter" },
            React.createElement("button", {
              className: "xcodexManagedAgentReload",
              type: "button",
              disabled: busy || loading,
              onClick: () => setReload((value) => value + 1)
            }, refreshIcon(React), ctx.chinese ? "\u91CD\u65B0\u52A0\u8F7D Agent" : "Reload Agents")
          )
        ) : null
      );
    }
    return { NewSession, SessionLogo, isManaged, agentId, imageLimits, subscribeCatalog };
  }

  // packages/plugin/src/client/managed-composer/composer-images.ts
  var COMPOSER_IMAGE_MEDIA_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"], DEFAULT_IMAGE_LIMITS = {
    maxImageBytes: 8388608,
    maxImagesPerMessage: 4,
    maxMessageImageBytes: 33554432,
    mediaTypes: COMPOSER_IMAGE_MEDIA_TYPES
  }, ComposerImageError = class extends Error {
    code;
    constructor(code) {
      super(code), this.name = "ComposerImageError", this.code = code;
    }
  }, arrayBufferReader = {
    async read(file) {
      return new Uint8Array(await file.arrayBuffer());
    }
  };
  function isSupportedImageType(type, limits = DEFAULT_IMAGE_LIMITS) {
    return limits.mediaTypes.includes(type);
  }
  function imagesFromFileList(files, limits = DEFAULT_IMAGE_LIMITS) {
    let result = [];
    if (!files || typeof files.length != "number") return result;
    for (let i = 0; i < files.length; i++) {
      let file = files.item(i);
      file && isSupportedImageType(file.type, limits) && result.push(file);
    }
    return result;
  }
  function isDataTransfer(value) {
    return typeof value == "object" && value !== null && ("items" in value || "files" in value);
  }
  function imagesFromClipboard(source, limits = DEFAULT_IMAGE_LIMITS) {
    let transfer = isDataTransfer(source) ? source : source?.clipboardData;
    if (!transfer) return [];
    let items = transfer.items;
    if (items && typeof items.length == "number") {
      let result = [];
      for (let i = 0; i < items.length; i++) {
        let item = items[i];
        if (!item || item.kind !== "file" || !isSupportedImageType(item.type, limits)) continue;
        let file = item.getAsFile();
        file && result.push(file);
      }
      return result;
    }
    return imagesFromFileList(transfer.files, limits);
  }
  var CANONICAL_BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
  function isCanonicalBase64(value) {
    return typeof value == "string" && value.length > 0 && value.length % 4 === 0 && CANONICAL_BASE64.test(value);
  }
  var BASE64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  function bytesToBase64(bytes) {
    let out = "";
    for (let i = 0; i < bytes.length; i += 3) {
      let a = bytes[i], b = bytes[i + 1], c = bytes[i + 2];
      out += BASE64_ALPHABET[a >> 2] + BASE64_ALPHABET[(a & 3) << 4 | (b ?? 0) >> 4] + (b === void 0 ? "=" : BASE64_ALPHABET[(b & 15) << 2 | (c ?? 0) >> 6]) + (c === void 0 ? "=" : BASE64_ALPHABET[c & 63]);
    }
    return out;
  }
  function base64Bytes(data) {
    let padding = data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0;
    return data.length / 4 * 3 - padding;
  }
  async function readImageBlock(file, reader = arrayBufferReader, limits = DEFAULT_IMAGE_LIMITS) {
    if (!isSupportedImageType(file.type, limits)) throw new ComposerImageError("unsupported-type");
    let mediaType = file.type, raw;
    try {
      raw = await reader.read(file);
    } catch {
      throw new ComposerImageError("invalid");
    }
    if (typeof raw == "string") {
      if (!isCanonicalBase64(raw)) throw new ComposerImageError("invalid");
      return { type: "image", mediaType, data: raw };
    }
    if (raw.byteLength === 0) throw new ComposerImageError("invalid");
    return { type: "image", mediaType, data: bytesToBase64(raw) };
  }
  function createPendingImages() {
    let items = [], nextId = 1, total = 0;
    return {
      async add(file, reader = arrayBufferReader, limits = DEFAULT_IMAGE_LIMITS) {
        if (!isSupportedImageType(file.type, limits)) return { ok: !1, error: "unsupported-type" };
        if (items.length >= limits.maxImagesPerMessage) return { ok: !1, error: "too-many-images" };
        if (file.size > limits.maxImageBytes) return { ok: !1, error: "too-large" };
        if (total + file.size > limits.maxMessageImageBytes) return { ok: !1, error: "images-too-large" };
        let block = await readImageBlock(file, reader, limits), bytes = base64Bytes(block.data);
        if (bytes > limits.maxImageBytes) return { ok: !1, error: "too-large" };
        if (total + bytes > limits.maxMessageImageBytes) return { ok: !1, error: "images-too-large" };
        let image = { id: nextId++, mediaType: block.mediaType, bytes, block, removed: !1 };
        return items.push(image), total += bytes, { ok: !0, index: items.length - 1, image };
      },
      remove(index) {
        if (!Number.isInteger(index) || index < 0 || index >= items.length) return { ok: !1, error: "invalid-index" };
        let [image] = items.splice(index, 1);
        return image.removed = !0, total -= image.bytes, { ok: !0, image };
      },
      clear() {
        for (let image of items) image.removed = !0;
        items.length = 0, total = 0;
      },
      count() {
        return items.length;
      },
      totalBytes() {
        return total;
      },
      list() {
        return items.slice();
      },
      blocks() {
        return items.map((item) => item.block);
      }
    };
  }
  var COMPOSER_IMAGE_MESSAGES = {
    zh: {
      "unsupported-type": () => "\u53EA\u652F\u6301 PNG\u3001JPEG\u3001WebP\u3001GIF \u56FE\u7247",
      "too-large": (limits) => `\u5355\u5F20\u56FE\u7247\u4E0D\u80FD\u8D85\u8FC7 ${formatBytes(limits.maxImageBytes)}`,
      "too-many-images": (limits) => `\u4E00\u6761\u6D88\u606F\u6700\u591A\u53D1\u9001 ${limits.maxImagesPerMessage} \u5F20\u56FE\u7247`,
      "images-too-large": (limits) => `\u672C\u6761\u6D88\u606F\u7684\u56FE\u7247\u5408\u8BA1\u4E0D\u80FD\u8D85\u8FC7 ${formatBytes(limits.maxMessageImageBytes)}`,
      invalid: () => "\u56FE\u7247\u65E0\u6CD5\u8BFB\u53D6\uFF0C\u8BF7\u6362\u4E00\u5F20\u8BD5\u8BD5",
      "invalid-index": () => "\u56FE\u7247\u5DF2\u88AB\u79FB\u9664"
    },
    en: {
      "unsupported-type": () => "Only PNG, JPEG, WebP and GIF images are supported",
      "too-large": (limits) => `An image cannot exceed ${formatBytes(limits.maxImageBytes)}`,
      "too-many-images": (limits) => `A message can carry at most ${limits.maxImagesPerMessage} images`,
      "images-too-large": (limits) => `Images in one message cannot exceed ${formatBytes(limits.maxMessageImageBytes)} in total`,
      invalid: () => "The image could not be read. Try another one.",
      "invalid-index": () => "The image was already removed"
    }
  };
  function formatBytes(bytes) {
    let unit = bytes >= 1048576 ? [1048576, "MiB"] : bytes >= 1024 ? [1024, "KiB"] : [1, "B"], value = bytes / unit[0];
    return `${Number.isInteger(value) ? value : value.toFixed(1)} ${unit[1]}`;
  }
  function describeImageError(error, chinese, limits = DEFAULT_IMAGE_LIMITS) {
    return (chinese ? COMPOSER_IMAGE_MESSAGES.zh : COMPOSER_IMAGE_MESSAGES.en)[error](limits);
  }
  function imageErrorId(value) {
    return value === "unsupported-type" || value === "too-large" || value === "too-many-images" || value === "images-too-large" || value === "invalid" || value === "invalid-index" ? value : "invalid";
  }

  // packages/plugin/src/client/managed-composer/composer-model.ts
  function groupsOf(state) {
    return Array.isArray(state.groups) ? state.groups : [];
  }
  var effortNames = { none: "\u5173\u95ED", minimal: "\u6700\u4F4E", low: "\u4F4E", medium: "\u4E2D", high: "\u9AD8", xhigh: "\u8D85\u9AD8", max: "\u6700\u9AD8" };
  function createModelPicker(React, options, chinese) {
    return function({ sessionId, agentId }) {
      let directory = options.directory(sessionId), [state, setState] = React.useState(() => directory?.store.getSnapshot() ?? {}), picker = React.useRef(null), [open, setOpen] = React.useState(null);
      if (React.useEffect(() => {
        if (setOpen(null), directory !== void 0)
          return setState(directory.store.getSnapshot()), directory.store.subscribe(() => setState(directory.store.getSnapshot()));
      }, [sessionId, directory]), React.useEffect(() => {
        if (!open || typeof document > "u") return;
        let outside = (event) => {
          picker.current?.contains(event.target) || setOpen(null);
        }, escape = (event) => {
          event.key === "Escape" && (setOpen(null), picker.current?.querySelector("button[aria-expanded=true]")?.focus());
        };
        return document.addEventListener("pointerdown", outside), document.addEventListener("focusin", outside), document.addEventListener("keydown", escape), () => {
          document.removeEventListener("pointerdown", outside), document.removeEventListener("focusin", outside), document.removeEventListener("keydown", escape);
        };
      }, [open]), directory === void 0) return null;
      let loading = state.status === "loading" || state.status === "selecting", error = typeof state.error == "string" ? state.error : "", current = state.current, groups = groupsOf(state), group = groups.find((item) => item.id === current?.provider) ?? groups[0], active = group?.models.find((item) => item.id === current?.model), efforts = active?.reasoning?.efforts ?? [], effortName = (item) => chinese ? effortNames[item.id] ?? item.name : item.name, effort = efforts.find((item) => item.id === (current?.reasoningEffort ?? active?.reasoning?.defaultEffort)), effortTitle = chinese ? "\u601D\u8003\u5F3A\u5EA6" : "Reasoning effort", modelTitle = chinese ? "\u9009\u62E9\u6A21\u578B" : "Choose model", showEffort = efforts.length > 0 || (agentId ?? current?.provider ?? group?.id) === "codex", trigger = (kind, title, label) => React.createElement("button", {
        type: "button",
        className: "xcodexManagedComposerModelButton",
        "data-kind": kind,
        "data-testid": kind === "model" ? "managed-composer-model" : "managed-composer-reasoning",
        "aria-haspopup": "menu",
        "aria-expanded": open === kind,
        title,
        disabled: state.status === "selecting",
        onClick: () => {
          setOpen(open === kind ? null : kind), open !== kind && !loading && !groups.length && (options.load?.(sessionId) ?? directory.load()).catch(() => {
          });
        }
      }, label), choose = (provider, model, preferred) => {
        let reasoning = model.reasoning, value = reasoning?.efforts.find((item) => item.id === preferred) ?? reasoning?.efforts.find((item) => item.id === reasoning.defaultEffort) ?? reasoning?.efforts[0];
        setOpen(null), directory.select({ provider, model: model.id, ...value ? { reasoningEffort: value.id } : {} }).catch(() => {
        });
      }, rows = open === "effort" && active && group ? efforts.map((item) => React.createElement("button", {
        key: item.id,
        type: "button",
        role: "menuitem",
        "data-testid": "managed-composer-effort",
        "aria-pressed": effort?.id === item.id,
        onClick: () => choose(group.id, active, item.id)
      }, effortName(item))) : open === "model" ? groups.flatMap((provider) => provider.models.map((model) => React.createElement("button", {
        key: provider.id + ":" + model.id,
        type: "button",
        role: "menuitem",
        "data-model": model.id,
        "aria-pressed": current?.provider === provider.id && current.model === model.id,
        onClick: () => choose(provider.id, model, current?.reasoningEffort)
      }, model.name))) : [], empty = open === "model" ? chinese ? "\u6682\u65E0\u53EF\u7528\u6A21\u578B" : "No available models" : active ? chinese ? "\u5F53\u524D\u6A21\u578B\u4E0D\u652F\u6301\u8C03\u6574\u601D\u8003\u5F3A\u5EA6" : "This model has no adjustable effort" : chinese ? "\u8BF7\u5148\u9009\u62E9\u6A21\u578B" : "Choose a model first";
      return React.createElement(
        "div",
        { className: "xcodexManagedComposerModel", ref: picker },
        showEffort ? trigger("effort", effortTitle, effort ? effortTitle + " \xB7 " + effortName(effort) : effortTitle) : null,
        trigger("model", modelTitle, active?.name ?? current?.model ?? modelTitle),
        open ? React.createElement(
          "div",
          { className: "xcodexManagedComposerModelMenu", role: "menu", "data-kind": open },
          React.createElement("strong", null, open === "model" ? modelTitle : effortTitle),
          error ? React.createElement("p", { className: "xaError", role: "alert" }, error) : null,
          !error && !rows.length ? React.createElement(
            "div",
            { role: "status" },
            loading ? chinese ? "\u6B63\u5728\u52A0\u8F7D\u2026" : "Loading\u2026" : empty
          ) : null,
          ...rows
        ) : null,
        !open && error ? React.createElement("span", { className: "xaError", role: "alert" }, error) : null
      );
    };
  }

  // packages/plugin/src/client/managed-composer/composer-body.ts
  function queuePreview(content, chinese) {
    if (!Array.isArray(content) || content.length === 0) return chinese ? "\u5F85\u53D1\u9001\u6D88\u606F" : "Pending message";
    let images = 0, text = content.filter((part) => part.type === "text" && typeof part.text == "string").map((part) => part.text.trim()).filter(Boolean).join(" ");
    for (let part of content) part.type === "image" && (images += 1);
    return text === "" ? chinese ? `${images} \u5F20\u56FE\u7247` : `${images} image${images === 1 ? "" : "s"}` : images === 0 ? text : `${text} \xB7 ${chinese ? `${images} \u5F20\u56FE\u7247` : `${images} image${images === 1 ? "" : "s"}`}`;
  }
  var CHAT_STATE_POLL_MS = 1e3;
  function record3(value) {
    return typeof value == "object" && value !== null ? value : {};
  }
  function errorCode(reason2) {
    return reason2 instanceof Error ? reason2.message : typeof reason2 == "string" ? reason2 : String(reason2);
  }
  function readChatState(value) {
    let state = record3(value);
    return {
      questions: Array.isArray(state.questions) ? state.questions : [],
      queue: Array.isArray(state.queue) ? state.queue : [],
      paused: state.paused === !0,
      // Absent on an older Host, where only the client-side signals below apply.
      running: state.running === !0
    };
  }
  function glyph(React, name) {
    return React.createElement("svg", {
      width: 19,
      height: 19,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: name === "attach" ? 1.7 : 2.2,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": !0
    }, name === "stop" ? React.createElement("rect", { x: 6, y: 6, width: 12, height: 12, rx: 2, fill: "currentColor", stroke: "none" }) : React.createElement("path", { d: name === "attach" ? "M12 4v16M4 12h16" : "M12 20V4m-7 7 7-7 7 7" }));
  }
  function createComposerBody(React, chinese, dependencies) {
    let lookupDirectory = dependencies.modelDirectory ? (sessionId) => dependencies.modelDirectory(sessionId) ?? void 0 : void 0, ModelPicker = lookupDirectory ? createModelPicker(React, { directory: lookupDirectory }, chinese) : void 0;
    return function(props) {
      let sessionId = props.sessionId ?? props.matched?.sessionId ?? "", agent = dependencies.agentId?.(sessionId), agentName = agent === "claude" || agent === "claude-code" ? "Claude Code" : agent === "codex" ? "Codex" : agent, [draft, setDraft] = React.useState(""), [sending, setSending] = React.useState(!1), [error, setError] = React.useState(""), [notice, setNotice] = React.useState(""), [queueRunning, setQueueRunning] = React.useState(!1), [turnRunning, setTurnRunning] = React.useState(!1), [queueItems, setQueueItems] = React.useState([]), [queuePaused, setQueuePaused] = React.useState(!1), queueBusy = React.useRef(!1), images = React.useRef(void 0), fileInput = React.useRef(null);
      images.current === void 0 && (images.current = createPendingImages());
      let [imageCount, setImageCount] = React.useState(0), [imageError, setImageError] = React.useState(""), [dragging, setDragging] = React.useState(!1), limits = React.useRef(void 0), [supportsImages, setSupportsImages] = React.useState(!1), showPicker = supportsImages || agent === "claude" || agent === "claude-code" || agent === "codex", sessionEpoch = React.useRef(0), reading = React.useRef(!1), [loadingImage, setLoadingImage] = React.useState(!1);
      React.useEffect(() => {
        let revision = 0, refresh = () => {
          let current = ++revision;
          dependencies.imageLimits?.(sessionId).then((value) => {
            current === revision && (limits.current = value, setSupportsImages(!!value));
          }, () => {
            current === revision && (limits.current = void 0, setSupportsImages(!1));
          });
        };
        limits.current = void 0, setSupportsImages(!1);
        let unsubscribe = dependencies.subscribeCapabilities?.(refresh);
        return refresh(), () => {
          revision++, unsubscribe?.();
        };
      }, [sessionId]);
      let inFlight = React.useRef(!1), attempt = React.useRef(void 0);
      React.useEffect(() => {
        let live = !0, pending = !1, unavailable = !1;
        setQueueRunning(!1), setTurnRunning(!1), setError(""), setNotice(""), setDragging(!1), setDraft(""), setSending(!1), setLoadingImage(!1), setQueueItems([]), setQueuePaused(!1), queueBusy.current = !1, inFlight.current = !1, reading.current = !1, images.current = createPendingImages(), setImageCount(0), setImageError(""), attempt.current = void 0;
        let refresh = async () => {
          if (!(pending || unavailable)) {
            pending = !0;
            try {
              let state = readChatState(await dependencies.chatState(sessionId));
              live && (setQueueRunning(state.queue.some((item) => item.state === "dispatching")), setTurnRunning(state.running), setQueueItems(state.queue.filter((item) => item.state === "queued")), setQueuePaused(state.paused && state.queue.some((item) => item.state === "queued")));
            } catch (reason2) {
              live && errorCode(reason2).includes("MANAGED_SESSION_NOT_FOUND") && (unavailable = !0);
            } finally {
              pending = !1;
            }
          }
        };
        refresh();
        let timer = setInterval(() => {
          refresh();
        }, CHAT_STATE_POLL_MS);
        return () => {
          live = !1, sessionEpoch.current++, clearInterval(timer);
        };
      }, [sessionId]);
      let hasImages = imageCount > 0, canSend = (draft.trim() !== "" || hasImages) && !sending && !loadingImage, running = sending || queueRunning || turnRunning, addImages = async (files) => {
        if (inFlight.current || reading.current) return;
        setError(""), setImageError("");
        let epoch = sessionEpoch.current, pending = images.current;
        reading.current = !0, setLoadingImage(!0);
        try {
          let policy = limits.current;
          if (!policy && dependencies.imageLimits) {
            let timer;
            try {
              policy = await Promise.race([
                dependencies.imageLimits(sessionId, !0),
                new Promise((_, reject) => {
                  timer = setTimeout(() => reject(new Error("timeout")), 8e3);
                })
              ]);
            } catch {
              epoch === sessionEpoch.current && setImageError(chinese ? "\u65E0\u6CD5\u8BFB\u53D6\u4E3B\u673A\u56FE\u7247\u8BBE\u7F6E\uFF0C\u8BF7\u68C0\u67E5\u8FDE\u63A5\u540E\u91CD\u8BD5\u3002" : "Could not load image settings. Check the host connection.");
              return;
            } finally {
              clearTimeout(timer);
            }
            if (epoch !== sessionEpoch.current) return;
            limits.current = policy, setSupportsImages(!!policy);
          }
          if (!policy) {
            setImageError(chinese ? "\u6B64\u4F1A\u8BDD\u4E0D\u652F\u6301\u56FE\u7247\uFF0C\u8BF7\u68C0\u67E5 DSH \u4E3B\u673A\u7684\u9644\u4EF6\u670D\u52A1\u3002" : "This session does not accept images. Check the DSH attachment service.");
            return;
          }
          for (let file of files) {
            if (!isSupportedImageType(file.type, policy)) {
              setImageError(describeImageError("unsupported-type", chinese, policy));
              break;
            }
            let result = await pending.add(file, void 0, policy);
            if (epoch !== sessionEpoch.current) return;
            if (!result.ok) {
              setImageError(describeImageError(result.error, chinese, limits.current));
              break;
            }
          }
        } catch (reason2) {
          epoch === sessionEpoch.current && setImageError(describeImageError(imageErrorId(errorCode(reason2)), chinese, limits.current));
        } finally {
          epoch === sessionEpoch.current && (reading.current = !1, setLoadingImage(!1), setImageCount(pending.count()));
        }
      }, removeImage = (index) => {
        images.current.remove(index), setImageCount(images.current.count());
      }, onPaste = (event) => {
        let files = imagesFromClipboard(event.clipboardData, limits.current);
        files.length !== 0 && (event.preventDefault(), addImages(files));
      }, onDragOver = (event) => {
        let transfer = event.dataTransfer;
        !transfer || !Array.from(transfer.items ?? []).some((item) => item.kind === "file" && isSupportedImageType(item.type, limits.current)) && !imagesFromFileList(transfer.files, limits.current).length || (event.preventDefault(), dragging || setDragging(!0));
      }, onDragLeave = (event) => {
        setDragging(!1);
      }, onDrop = (event) => {
        setDragging(!1);
        let files = imagesFromClipboard(event.dataTransfer, limits.current);
        files.length !== 0 && (event.preventDefault(), addImages(files));
      }, onPick = (event) => {
        let input = event.target, files = imagesFromFileList(input.files, limits.current);
        input.value = "", files.length !== 0 && addImages(files);
      }, send = async () => {
        let text = draft.trim();
        if (!text && !hasImages || inFlight.current || reading.current) return;
        let epoch = sessionEpoch.current;
        inFlight.current = !0, setSending(!0), setError(""), setNotice("");
        let content = [
          ...images.current.blocks(),
          ...text === "" ? [] : [{ type: "text", text }]
        ], signature = text + `
` + images.current.list().map((image) => image.id).join(",");
        attempt.current?.text !== signature && (attempt.current = { text: signature, requestId: dependencies.newRequestId() });
        let requestId = attempt.current.requestId;
        try {
          let result = record3(await dependencies.prompt({ sessionId, requestId, content }));
          if (epoch !== sessionEpoch.current) return;
          attempt.current = void 0, images.current.clear(), setImageCount(0), setDraft(""), result.queued === !0 && setNotice(chinese ? "\u5DF2\u6392\u961F" : "Queued");
        } catch (reason2) {
          if (epoch !== sessionEpoch.current) return;
          let code = errorCode(reason2);
          code.includes("MANAGED_SEND_OUTCOME_UNKNOWN") ? setError(chinese ? "\u53D1\u9001\u7ED3\u679C\u672A\u77E5\uFF0C\u8BF7\u5148\u6838\u5BF9\u4F1A\u8BDD\u4E2D\u7684\u6D88\u606F\u518D\u51B3\u5B9A\u662F\u5426\u91CD\u53D1\u3002" : "The send outcome is unknown. Check the conversation before sending again.") : code.includes("MANAGED_SESSION_BUSY") ? setError(chinese ? "\u4F1A\u8BDD\u6B63\u5FD9\uFF0C\u8BF7\u7A0D\u5019\u6216\u5148\u505C\u6B62\u5F53\u524D\u56DE\u7B54\u3002" : "The session is busy. Wait for it, or stop the current turn first.") : setError(code);
        } finally {
          epoch === sessionEpoch.current && (inFlight.current = !1, setSending(!1));
        }
      }, stop = async () => {
        setError(""), setNotice("");
        let epoch = sessionEpoch.current;
        try {
          await dependencies.cancel(sessionId);
        } catch (reason2) {
          epoch === sessionEpoch.current && setError(errorCode(reason2));
        }
      }, removeFromQueue = async (requestId) => {
        if (queueBusy.current) return;
        queueBusy.current = !0, setError("");
        let epoch = sessionEpoch.current;
        try {
          await dependencies.removeFromQueue?.(sessionId, requestId);
        } catch (reason2) {
          epoch === sessionEpoch.current && setError(errorCode(reason2));
        } finally {
          queueBusy.current = !1;
        }
      }, resume = async () => {
        if (queueBusy.current) return;
        queueBusy.current = !0, setError("");
        let epoch = sessionEpoch.current;
        try {
          await dependencies.resumeQueue?.(sessionId);
        } catch (reason2) {
          epoch === sessionEpoch.current && setError(errorCode(reason2));
        } finally {
          queueBusy.current = !1;
        }
      }, onKeyDown = (event) => {
        let key = event;
        key.key !== "Enter" || key.shiftKey || key.isComposing || (key.preventDefault(), send());
      }, dockOpen = queueItems.length > 0;
      return React.createElement(
        "div",
        { className: "xaManagedSeat" },
        agent && agentName ? React.createElement(
          "div",
          { className: "xaManagedHeading" },
          agentGlyph(React, agent),
          agentName
        ) : null,
        dockOpen ? React.createElement(
          "div",
          { className: "xcodexManagedQueueDock", "data-testid": "managed-queue-dock" },
          React.createElement(
            "ul",
            null,
            ...queueItems.map((item) => React.createElement(
              "li",
              {
                key: item.requestId,
                className: "xcodexManagedQueueRow",
                "data-state": item.state
              },
              React.createElement("span", { className: "xcodexManagedQueuePreview" }, queuePreview(item.content, chinese)),
              React.createElement("button", {
                type: "button",
                "data-testid": "managed-queue-remove",
                "aria-label": chinese ? "\u79FB\u9664\u6392\u961F\u6D88\u606F" : "Remove queued message",
                title: chinese ? "\u79FB\u9664" : "Remove",
                disabled: queueBusy.current,
                onClick: () => {
                  removeFromQueue(item.requestId);
                }
              }, "\xD7")
            ))
          )
        ) : null,
        queuePaused ? React.createElement(
          "div",
          { className: "xcodexManagedQueueResume", "data-testid": "managed-queue-resume" },
          React.createElement("button", {
            type: "button",
            disabled: queueBusy.current,
            onClick: () => {
              resume();
            }
          }, chinese ? "\u7EE7\u7EED\u53D1\u9001\u6392\u961F\u6D88\u606F" : "Resume queued messages")
        ) : null,
        React.createElement(
          "div",
          {
            className: "xcodexManagedComposer",
            "data-testid": "managed-composer",
            "data-session-id": sessionId,
            "data-dragging": dragging ? "true" : void 0,
            onPaste,
            onDragOver,
            onDragLeave,
            onDrop
          },
          hasImages ? React.createElement(
            "div",
            { className: "xcodexManagedComposerImages" },
            ...images.current.list().map((image, index) => React.createElement(
              "span",
              {
                key: image.id,
                className: "xcodexManagedComposerImage",
                "data-testid": "managed-composer-image"
              },
              // The preview is only a display copy; the sent bytes come from the pending list.
              React.createElement("img", { src: `data:${image.block.mediaType};base64,${image.block.data}`, alt: "" }),
              React.createElement("button", {
                type: "button",
                "data-testid": "managed-composer-image-remove",
                "aria-label": chinese ? "\u79FB\u9664\u56FE\u7247" : "Remove image",
                disabled: sending,
                onClick: () => removeImage(index)
              }, "\xD7")
            ))
          ) : null,
          React.createElement("textarea", {
            className: "xcodexManagedComposerInput",
            "aria-label": chinese ? "\u6D88\u606F" : "Message",
            placeholder: agentName ? chinese ? `\u7ED9 ${agentName} \u53D1\u9001\u6D88\u606F\u2026` : `Message ${agentName}\u2026` : chinese ? "\u8F93\u5165\u6D88\u606F\u2026" : "Send a message\u2026",
            rows: 1,
            value: draft,
            disabled: sending,
            onChange: (event) => {
              setDraft(event.target.value), setError(""), setNotice("");
            },
            onKeyDown
          }),
          React.createElement(
            "div",
            { className: "xcodexManagedComposerActions" },
            showPicker ? React.createElement("input", {
              type: "file",
              accept: COMPOSER_IMAGE_MEDIA_TYPES.join(","),
              multiple: !0,
              hidden: !0,
              "data-testid": "managed-composer-image-input",
              "aria-hidden": !0,
              tabIndex: -1,
              ref: fileInput,
              onChange: onPick
            }) : null,
            showPicker ? React.createElement("button", {
              type: "button",
              "data-testid": "managed-composer-image-pick",
              title: chinese ? "\u6DFB\u52A0\u56FE\u7247" : "Add images",
              "aria-label": chinese ? "\u6DFB\u52A0\u56FE\u7247" : "Add images",
              className: "xaAttach",
              disabled: sending || loadingImage,
              onClick: () => {
                fileInput.current?.click();
              }
            }, glyph(React, "attach")) : null,
            // The model menu sits where DSH's own composer had it; it is absent without a model directory.
            ModelPicker ? React.createElement(ModelPicker, { key: sessionId, sessionId, agentId: agent }) : null,
            React.createElement("span", { className: "xaComposerSpace" }),
            notice || loadingImage ? React.createElement(
              "small",
              { role: "status" },
              loadingImage ? chinese ? "\u8BFB\u53D6\u56FE\u7247\u2026" : "Reading\u2026" : notice
            ) : null,
            React.createElement(
              "span",
              { className: "xaSignature", title: "Xagent" },
              React.createElement("img", { src: brandIcon, alt: "", width: 16, height: 16 }),
              "Xagent"
            ),
            running ? React.createElement("button", {
              type: "button",
              className: "xaStop",
              "aria-label": chinese ? "\u505C\u6B62" : "Stop",
              "data-testid": "managed-composer-stop",
              title: chinese ? "\u505C\u6B62" : "Stop",
              onClick: () => {
                stop();
              }
            }, glyph(React, "stop")) : null,
            React.createElement("button", {
              type: "button",
              className: "xaSend",
              "data-testid": "managed-composer-send",
              disabled: !canSend,
              title: chinese ? "Enter \u53D1\u9001\uFF0CShift + Enter \u6362\u884C" : "Enter to send, Shift + Enter for a new line",
              onClick: () => {
                send();
              }
            }, glyph(React, "send"), React.createElement(
              "span",
              { className: "xaSrOnly" },
              sending ? chinese ? "\u53D1\u9001\u4E2D\u2026" : "Sending\u2026" : chinese ? "\u53D1\u9001" : "Send"
            ))
          ),
          error ? React.createElement("p", { className: "xaError", role: "alert" }, error) : null,
          imageError ? React.createElement("p", { className: "xaError", role: "alert" }, imageError) : null
        )
      );
    };
  }

  // packages/plugin/src/client/managed-composer/managed-composer.ts
  function createManagedComposer(React, chinese, dependencies) {
    return dependencies ? createComposerBody(React, chinese, dependencies) : function(props) {
      let sessionId = props.sessionId ?? props.matched?.sessionId ?? "";
      return React.createElement("div", {
        className: "xcodexManagedComposer",
        "data-testid": "managed-composer",
        "data-session-id": sessionId
      }, chinese ? "\u6258\u7BA1\u4F1A\u8BDD\u8F93\u5165\u6846" : "Managed session composer");
    };
  }

  // packages/plugin/src/client/managed-composer/index.ts
  function managedComposerSelector(owner, isManaged) {
    let sessionId = owner?.sessionId;
    return typeof sessionId != "string" || sessionId === "" ? null : isManaged(sessionId) ? { sessionId } : null;
  }
  var MANAGED_COMPOSER_PRIORITY = 10;
  function installManagedComposer(React, ctx, options) {
    let ManagedComposer = createManagedComposer(React, options.chinese === !0, options.dependencies), disposed = !1, unregister, register = () => {
      let dispose = ctx.slots.register({
        name: "conversation.composer",
        priority: MANAGED_COMPOSER_PRIORITY,
        select: (owner) => managedComposerSelector(owner, options.isManaged)
      }, ManagedComposer);
      return disposed ? (dispose?.(), () => {
      }) : (unregister = dispose, dispose);
    };
    return ctx.slots.inject("conversation.composer", register), () => {
      disposed = !0, unregister?.(), unregister = void 0;
    };
  }

  // packages/plugin/src/client/portal.ts
  function renderBodyPortal(portal, children) {
    if (typeof portal != "function" || typeof document > "u" || document === null) return children;
    let body = document.body;
    if (body == null) return children;
    try {
      return portal(children, body);
    } catch {
      return children;
    }
  }

  // packages/plugin/src/client-locale.ts
  var localeNamespace = "xcodex-remote", en = {
    xcodexGoogleLogin: "Sign in with Google",
    xcodexInvalidLogin: "Email or password is incorrect. If you registered with Google, use Google sign-in or set a password on Xcodex.",
    browserLoginStart: "Sign in with your Xcodex account",
    browserLoginOpen: "Sign in via browser \u2197",
    browserLoginWaiting: "Waiting for browser authorization\u2026",
    browserHelp: "Browser did not open?",
    copyLoginLink: "Copy login link",
    loginCopied: "Copied",
    loginCopyFailed: "Use the link above to reopen the browser.",
    browserReopen: "Reopen browser \u2197",
    linkDevices: "Connect your devices",
    linkDevicesHint: "Continue your session on a phone or another computer.",
    connectComputer: "Connect",
    installGuide: "Installation and upgrades",
    releaseHistory: "Releases",
    projectLicense: "Project and licenses",
    browserLoginCancel: "Cancel login",
    browserLoginExpired: "Login expired or cancelled. Start again.",
    serverSavedLive: "Server address saved and applied.",
    saveServerBeforeLogin: "Save the Server address before continuing sign-in or pairing.",
    pairingLoginTab: "DSH Go pairing",
    pairingTitle: "Pair with DSH Go",
    pairingHint: `Scan in DSH Go and confirm on your phone.
Then enter the phone code on this computer and confirm binding.`,
    pairingHostOnly: "New Hosts accept connections only. Pairing does not enable control of other devices.",
    pairingSaveServer: "Save the Server address before pairing.",
    pairingScan: "Scan this QR code in DSH Go and confirm on your phone.",
    pairingEnter: "Check the requesting phone, then enter its code.",
    pairingComplete: "Paired. DSH Go can now connect to this Host.",
    pairingPending: "Recover the original submission without changing the code.",
    pairingClosed: "Pairing ended. Generate a new QR code to start again.",
    pairingQr: "One-time DSH Go pairing QR code",
    pairingExpires: "Expires in {time}",
    pairingExpired: "Expired",
    pairingCode: "8-digit code shown on your phone",
    pairingWarning: "Only one submission is allowed. A wrong code invalidates this QR code; scan a new one.",
    pairingConfirm: "Confirm binding",
    pairingRetry: "Recover original submission",
    pairingCancel: "Cancel pairing",
    pairingStart: "Generate pairing QR code",
    pairingBusy: "Please wait\u2026",
    pairingUnsupported: "This Server does not support device pairing.",
    pairingError: `Could not finish pairing. Check the connection.
If a code was sent, recover the original submission without changing it.`,
    remoteTools: "Inject Remote Tools",
    remoteToolsHint: "Expose remote_* tools in sessions. On by default; turn it off when you do not need them. Changes apply after restarting the Host.",
    remoteToolsSaved: "Remote Tools setting saved.",
    debugLogging: "Debug logging",
    debugLoggingHint: "Write detailed connection diagnostics to the Host log. Applies immediately; turn off after troubleshooting.",
    terminalRemote: "Remote terminal",
    terminalRemoteHint: "Allow trusted Remote devices to run an interactive shell as this Host user. On by default; independent of Agent approvals. Toggling saves and applies immediately.",
    terminalRemoteUnavailable: "Remote terminal is unavailable. Enable Remote terminal in the Host Remote settings; the switch applies immediately.",
    terminalSaved: "Remote terminal setting saved. Applies immediately.",
    sidebarEntry: "Sidebar entry",
    sidebarEntryHint: "Standard keeps the Remote button in the sidebar footer. Compact moves it to the account row as an icon. Toggling applies immediately.",
    sidebarEntryStandard: "Standard",
    sidebarEntryCompact: "Compact",
    sidebarEntrySaved: "Sidebar entry style saved.",
    previewOpen: "Preview service",
    previewPort: "Host port",
    previewLocalOnly: "Preview requires Desktop or a browser connected to Harness on this computer.",
    settings: "Settings",
    pluginTitle: "Xagent",
    pluginDescription: "Connect your work computer and continue your agent sessions from your phone.",
    openPluginSettings: "Remote settings",
    expandSettings: "Show settings: {name}",
    collapseSettings: "Hide settings: {name}",
    unsaved: "Unsaved",
    associated: "Authorized",
    authorizationComplete: "Authorization complete",
    loadingSettings: "Loading Xagent settings\u2026",
    mode: "Mode",
    pluginMode: "Plugin mode",
    host: "Host",
    client: "Client",
    authorization: "Authorization",
    accountLabel: "Account",
    account: "Email address",
    hostRegistrationCode: "One-time device authorization code",
    ownedDeviceAuthorization: "Owned device",
    authorizedOn: "{role} is authorized on {serverUrl}.",
    readOnly: "This DSH profile does not provide writable user settings.",
    discard: "Discard",
    save: "Save",
    saving: "Saving\u2026",
    signOut: "Sign out",
    signingOut: "Signing out\u2026",
    hostName: "Host name",
    deviceId: "Device ID",
    serverUrl: "Server URL",
    serverUrlHint: "HTTPS origin used for account authorization and encrypted relay.",
    serverSaved: "Server address saved. Restart DSH to apply it.",
    codexRemote: "Codex Remote",
    codexRemoteHint: "Connect to CodeX projects on this Host.",
    codexSaved: "Codex Remote setting saved. Restart DSH to apply it.",
    cursorRemote: "Cursor ACP adapter (experimental)",
    cursorRemoteHint: "Enable the Cursor `agent acp` backend for the Agent ACP gateway. Requires local `agent login`. Restart DSH after changing this setting.",
    cursorSaved: "Cursor ACP adapter setting saved. Restart DSH to apply it.",
    authorizeFromRemote: "Sign in to manage this device and connect to your remote Hosts.",
    signInAccount: "Sign in",
    saveServerBeforeSignIn: "Save the Server address before signing in.",
    authorizationMethod: "Authorization method",
    accountPassword: "Account password",
    registrationCode: "Device authorization code",
    registrationCodeHint: "Generate it after signing in on the Server website. Use it once to connect this device.",
    accountHint: "The account must belong to the selected Server.",
    password: "Password",
    passwordHint: "Use the same Xcodex account on your phone and computer.",
    modeSavedNeedsAuthorization: "Mode saved. Authorize {role} before connecting. Existing registrations were kept.",
    modeSavedReused: "Mode saved. Existing registration reused. Restart Harness to apply.",
    modeSavedOwnedRole: "Mode saved. This owned device was authorized automatically. Restart Harness to apply.",
    enterRegistrationCode: "Enter the device authorization code.",
    enterAccountPassword: "Enter the Server account and password.",
    associationSaved: "Associated. Restart Harness to apply.",
    signedOut: "Signed out and disconnected from Remote.",
    remoteRequestFailed: "Remote mode request failed.",
    remoteControlUnavailable: "Remote plugin control is still starting. Restart DSH if it stays unavailable.",
    identityCorrupted: "Local Remote identity is corrupted. Reset the identity in Settings to recover.",
    credentialsCorrupted: "Local Remote credentials are corrupted. Sign out or reset the identity in Settings to recover.",
    identityLocked: "Local Remote identity is locked by another process. Stop other DSH instances and retry.",
    storageConflict: "Conflicting or unverified legacy Remote storage found. Stop all DSH instances and inspect it manually.",
    storageConflictEntry: 'Conflicting or unverified legacy Remote storage found. Unexpected entry "{name}" was found. Stop all DSH instances and inspect it manually.',
    retryStartup: "Retry Remote startup",
    retryStartupSuccess: "Remote startup completed.",
    resetIdentity: "Reset Remote Identity",
    resetIdentityHint: "Recreate local device key pairs if they are corrupted. You will need to sign in again.",
    resetIdentityConfirm: "Are you sure you want to reset the local Remote identity? You will need to sign in again.",
    resetIdentitySuccess: "Remote identity has been reset.",
    resettingAction: "Resetting\u2026",
    remoteStartupFailed: "Remote plugin failed to start.",
    switchTarget: "Switch Local / Remote Harness target",
    harnessTarget: "Harness target",
    close: "Close",
    refreshRemote: "Refresh remote hosts",
    refreshRemoteShort: "Refresh",
    local: "Local",
    remoteTarget: "Remote \xB7 {name}",
    remoteHostMention: "Remote \xB7 {platform}",
    thisMachineLocal: "This machine (Local)",
    currentDevice: "Current device",
    noRemoteHosts: "No remote hosts are currently available.",
    online: "Online",
    offline: "Offline",
    thisDevice: "This device",
    rename: "Rename",
    removeDevice: "Remove",
    deviceManagement: "Device management",
    refreshDevices: "Refresh",
    deviceListLoading: "Loading devices\u2026",
    deviceListError: "Could not load the device list. Check the Server connection and retry.",
    noDevices: "No other devices on this account.",
    renameDevicePrompt: "New name for {name}?",
    removeDeviceConfirm: "Remove {name} from the account? It loses access to all hosts and further pushes. Workspaces and chat history are kept.",
    deviceActionRetry: "Retry",
    deviceActionFailed: "The operation failed: {error}. The device list was not changed; retry when ready.",
    phoneNotifications: "Phone notifications",
    phoneNotificationsTitle: "Notify my phone about this computer's tasks",
    phoneNotificationsHint: "Includes tasks started here or on a phone. Turning this off keeps tracked live activities and iPhone alerts enabled by your own settings.",
    phoneNotificationsNone: "No phones are signed in on this account yet. Sign in on a phone and allow notifications first.",
    phoneNotificationsChoose: "Send to",
    phoneNotificationsEventApproval: "Needs approval",
    phoneNotificationsEventQuestion: "Needs a reply",
    phoneNotificationsEventDone: "Finished",
    phoneNotificationsEventFailed: "Failed",
    phoneNotificationsSave: "Save",
    phoneNotificationsSaveFailed: "Saving failed: {error}. Your edits are kept.",
    phoneNotificationsIneligible: "Could not save: a ticked phone is not on this account, or has not signed in and allowed notifications. Untick those phones and retry. Your edits are kept.",
    phoneNotificationsNotReady: " \u2014 not receiving yet: open the app on this phone and allow notifications",
    phoneNotificationsLoaded: "Notification preferences loaded.",
    phoneNotificationsError: "Could not load notification preferences. Check the Server connection and retry.",
    thisMachineHost: "This machine as Remote Host",
    connected: "Connected",
    connectedAs: "Connected as {account}",
    connection: "Connection",
    checkingConnection: "Checking connection\u2026",
    connecting: "Connecting",
    reconnecting: "Reconnecting",
    lastActive: "Last active: {time}",
    neverConnected: "No successful connection yet.",
    reconnect: "Reconnect",
    reconnectingAction: "Reconnecting\u2026",
    reconnectStarted: "Reconnect requested.",
    connectionAuthorizationExpired: "Authorization expired. Sign out and authorize this Host again.",
    connectionReplaced: "Another instance is using this Host identity. Stop it or use a separate DSH_HOME before reconnecting.",
    connectionCredentialsBusy: "Credential refresh is busy. The Host will retry. Remove a legacy refresh lock only after every instance stops.",
    connectionDeviceRevoked: "This Host was revoked on the Server. Sign out and authorize it again.",
    connectionOwnershipRequired: "The Server no longer recognizes this Host as an owned device.",
    connectionRateLimited: "The Server is receiving too many requests. Automatic retry will continue.",
    connectionVersionMismatch: "The Plugin and Server protocol versions are incompatible.",
    connectionInvalidResponse: "The Server returned an invalid control message.",
    connectionReachability: "Cannot reach the Server. Check the network and Server address.",
    connectionUnexpected: "The connection stopped unexpectedly. Automatic retry will continue.",
    hostSignInHint: "Sign in to authorize this Host on the selected Server.",
    checkingHost: "Checking Host registration\u2026",
    hostUnavailable: "Host unavailable: {error}",
    serverAccountEmail: "Server account email",
    serverAccountPassword: "Server account password",
    signInRegisterHost: "Sign in and register Host",
    signingIn: "Signing in\u2026",
    useRegistrationCode: "Use connection code",
    registering: "Registering\u2026",
    remoteEntry: "Remote",
    remoteTitle: "Xagent - Remote Workspace",
    remoteDescription: "Choose one of your Hosts, then select a working directory. The Harness interface stays on this device.",
    starProject: "Open source project, stars welcome~",
    chooseHost: "Host",
    manageHosts: "Manage Hosts",
    chooseDirectory: "Working directory",
    selectHostHint: "Select an online Host to browse its directories.",
    emptyDirectory: "This directory has no visible subdirectories.",
    openWorkspace: "Open workspace",
    openingWorkspace: "Opening\u2026",
    loadingDirectory: "Loading directories\u2026",
    remoteProgressCheckingHost: "Checking Host",
    remoteProgressCheckingHostDetail: "Finding the selected device and checking whether it is online.",
    remoteProgressAuthorizingPeer: "Verifying authorization",
    remoteProgressAuthorizingPeerDetail: "Confirming account membership and pinned Host identity.",
    remoteProgressOpeningChannel: "Opening encrypted channel",
    remoteProgressOpeningChannelDetail: "Trying LAN, P2P, TURN, then Relay if needed.",
    remoteProgressProbeLan: "Probing LAN",
    remoteProgressProbeLanDetail: "Checking whether the Host is reachable on the local network.",
    remoteProgressProbeP2p: "Probing P2P",
    remoteProgressProbeP2pDetail: "Checking direct internet candidates between this device and the Host.",
    remoteProgressProbeTurn: "Probing TURN",
    remoteProgressProbeTurnDetail: "Checking the TURN relay path for restricted networks.",
    remoteProgressProbeRelay: "Preparing Relay",
    remoteProgressProbeRelayDetail: "Preparing the encrypted Server Relay fallback if direct paths do not open.",
    remoteProgressTryingPrefix: "Trying ",
    remoteProgressUsingPrefix: "Using ",
    remoteProgressLoadingWorkspaces: "Loading workspaces",
    remoteProgressLoadingWorkspacesDetail: "Reading the remote Harness workspace list through the tunnel.",
    remoteProgressSwitchingWorkspace: "Switching interface",
    remoteProgressSwitchingWorkspaceDetail: "Handing the remote workspace to the local Harness UI.",
    remoteProgressReady: "Ready",
    remoteProgressReadyDetail: "The remote Host is connected and encrypted.",
    backToHosts: "Choose another Host",
    currentDirectory: "Selected directory",
    directoryTruncated: "Only part of this directory could be shown.",
    pluginVersion: "Plugin {version}",
    harnessVersion: "Harness {version}",
    updateAvailable: "\u2B06 Remote {latest} is available (current {current})",
    updateShort: "\u2B06 {version}",
    updateAvailableShort: "{version} available",
    updateBadge: "Update available",
    updateAvailableTag: "\u2B06 Update available",
    selfUpdateButton: "Update",
    selfUpdateChecking: "Checking\u2026",
    selfUpdateUpToDate: "Up to date",
    selfUpdateNotChecked: "Check for updates",
    updateConfirmPrompt: "Update to {latest}? (current {current})",
    updateCheckTitle: "Click to {label}",
    selfUpdateInstalling: "Installing\u2026",
    selfUpdateAwaitingRestart: "Restart to apply",
    selfUpdateActive: "Updated",
    selfUpdateFailed: "Update failed",
    existingWorkspaces: "DSH workspaces",
    remotePathPlaceholder: "/home/user/project",
    remotePathHint: "Enter an absolute directory path on the selected Host.",
    noRemoteWorkspaces: "No remote workspaces yet. Use + to add one.",
    activeRemote: "{name}",
    exitRemote: "Exit",
    addRemoteWorkspace: "Add remote workspace",
    addCodexWorkspace: "Add CodeX workspace",
    addCursorWorkspace: "Add Cursor workspace",
    addAntigravityWorkspace: "Add Antigravity workspace",
    addPiWorkspace: "Add Pi workspace",
    addOpencodeWorkspace: "Add OpenCode workspace",
    addClaudeWorkspace: "Add Claude workspace",
    addHermesWorkspace: "Add Hermes workspace",
    noCodexWorkspaces: "No CodeX workspaces yet.",
    noCursorWorkspaces: "No Cursor workspaces yet. Add a project directory to start.",
    noAntigravityWorkspaces: "No Antigravity workspaces yet. Add a project directory to start.",
    noPiWorkspaces: "No Pi workspaces yet. Add a project directory to start.",
    noOpencodeWorkspaces: "No OpenCode workspaces yet. Add a project directory to start.",
    noClaudeWorkspaces: "No Claude workspaces yet. Add a project directory to start.",
    noHermesWorkspaces: "No Hermes workspaces yet. Add a project directory to start.",
    cancelAddWorkspace: "Cancel",
    confirmAddWorkspace: "Add and open",
    showAllWorkspaces: "Show all DSH workspaces",
    showAllCodexWorkspaces: "Show all CodeX workspaces",
    showAllCursorWorkspaces: "Show all Cursor workspaces",
    showAllAntigravityWorkspaces: "Show all Antigravity workspaces",
    showAllPiWorkspaces: "Show all Pi workspaces",
    showAllOpencodeWorkspaces: "Show all OpenCode workspaces",
    showAllClaudeWorkspaces: "Show all Claude workspaces",
    showAllHermesWorkspaces: "Show all Hermes workspaces",
    remoteModeLabel: "Remote mode \xB7 {name}",
    remoteNetworkP2p: "P2P",
    remoteNetworkTurn: "TURN",
    remoteNetworkRelay: "Relay",
    remoteNetworkLan: "LAN",
    remoteNetworkOffline: "Disconnected",
    clientSignInAgain: "Authorization expired \xB7 Sign in again",
    remoteLinkEncrypted: "End-to-end encrypted",
    connectionRouteTitle: "Connection route",
    connectionRouteFrom: "From",
    connectionRouteVia: "Via",
    connectionRouteTo: "To",
    connectionRouteCurrentDevice: "This device",
    connectionRouteLan: "Local network",
    connectionRouteP2p: "Direct internet path",
    connectionRouteTurn: "TURN relay service",
    connectionRouteRelay: "Remote Server",
    connectionRouteHost: "Work computer running Harness",
    connectionRouteLanDetail: "Direct transfer over the local network",
    connectionRouteP2pDetail: "Direct transfer over the internet",
    connectionRouteTurnDetail: "Encrypted transfer through the TURN service",
    connectionRouteRelayDetail: "Encrypted transfer through the Remote Server",
    connectionRouteEncrypted: "Application data remains end-to-end encrypted along this route.",
    connectionDetailsConnection: "Connection",
    connectionDetailsWebRtc: "Network details \xB7 WebRTC / ICE",
    connectionId: "Connection ID",
    connectedAt: "Established",
    preferredTransports: "Attempt order",
    controlChannel: "Control channel",
    controlAddress: "Control address",
    serverUnavailableError: "Service unavailable. Please try again later.",
    connectionHoldCountdown: "Connection expires in {seconds}s",
    serverUnavailableCountdown: "Service unavailable \xB7 Connection expires in {seconds}s",
    unavailable: "Unavailable",
    serverUnavailableShort: "Service unavailable",
    serverUnavailable: "Server unavailable. Reconnecting.",
    serverUnavailableConnected: "Server unavailable. Device link active. Reconnecting.",
    serverLeaseExpiring: "Connection expires in {seconds}s.",
    serverRestored: "Server restored.",
    serverLinkDisconnected: "Connection lost.",
    controlStateConnecting: "Connecting",
    controlStateOpen: "Connected",
    controlStateClosing: "Closing",
    controlStateClosed: "Closed",
    peerState: "Peer connection",
    dataChannel: "DataChannel",
    localCandidate: "Local candidate",
    remoteCandidate: "Remote candidate",
    localAddress: "Local address",
    remoteAddress: "Remote address",
    networkProtocol: "Network protocol",
    relayProtocol: "TURN protocol",
    roundTripTime: "Round-trip time",
    availableBitrate: "Available outgoing bitrate",
    bytesSent: "WebRTC bytes sent",
    bytesReceived: "WebRTC bytes received",
    notProvided: "Not provided",
    candidateHost: "Local address \xB7 host",
    candidateSrflx: "Public address \xB7 srflx",
    candidatePrflx: "Peer address \xB7 prflx",
    candidateRelay: "TURN address \xB7 relay",
    openLocalWorkspaces: "Open local workspaces",
    clientSignInHint: "Sign in to this Server to list your remote Hosts.",
    signInClient: "Xagent:",
    signInClientDescription: "Connect once. Available anytime.",
    startSignIn: "Start sign-in",
    allowControlCurrentDevice: "Allow control of this device",
    allowControlDevice: "Allow control of this device",
    connectedClientCount: "{count} connected",
    checkAcp: "Check backend",
    checkingAcp: "Checking ACP\u2026",
    acpAvailable: "ACP available",
    acpUnavailable: "ACP unavailable",
    agentBackends: "More Coding Agents",
    acpDocumentation: "Read the documentation.",
    acpHint: "Connect through ACP. ",
    acpCheckPassed: "Check passed",
    acpCheckFailed: "Check failed",
    installOrConfigureAcp: "Install / Configure",
    configureAcp: "Auto-configure",
    installAcp: "Install & Configure",
    installingAcp: "Configuring\u2026",
    acpConfiguredNotice: "ACP backend automatically configured and enabled.",
    acpInstalledNotice: "ACP backend installed and enabled.",
    acpDownloadRequired: "Please download and install {backend} first: {url}",
    addAcp: "Add ACP",
    acpName: "Service name",
    acpCommand: "Command",
    acpArguments: "Arguments",
    removeAcp: "Remove",
    currentConnectedDevices: "Currently connected devices",
    noConnectedClients: "No devices are currently connected to this Host.",
    unknownDevice: "Unknown device",
    exitRemoteAccount: "Sign out",
    githubLogin: "GitHub QR",
    providerLogin: "{provider} QR",
    scanWithProvider: "Scan to continue with {provider}",
    loadingLoginProviders: "Loading sign-in methods\u2026",
    retryLoginProviders: "Retry loading sign-in methods",
    serverApplied: "Server address applied.",
    noLoginProviders: "QR sign-in is unavailable. Use email and password.",
    zhihuLogin: "Zhihu QR",
    scanWithGitHub: "Scan to continue with GitHub",
    scanWithZhihu: "Scan to continue with Zhihu",
    openInBrowser: "Continue in browser",
    scanLoginHint: "Authorize on your phone. This window will continue automatically.",
    currentServiceAddress: "Authorization service domain:",
    editServiceAddress: "Edit service address",
    restoreDefaultServiceAddress: "Restore default",
    cancelServiceAddressEdit: "Cancel",
    accountPasswordLogin: "Password",
    qrLoginExpired: "This QR code expired. Refresh it to continue.",
    refreshQrCode: "Refresh QR code",
    codexVirtualWorkspace: "CodeX virtual workspace",
    cursorVirtualWorkspace: "Cursor virtual workspace",
    antigravityVirtualWorkspace: "Antigravity virtual workspace",
    piVirtualWorkspace: "Pi virtual workspace",
    opencodeVirtualWorkspace: "OpenCode virtual workspace",
    claudeVirtualWorkspace: "Claude virtual workspace",
    hermesVirtualWorkspace: "Hermes virtual workspace",
    codexVirtualSessions: "Sessions"
  }, zh = {
    xcodexGoogleLogin: "\u4F7F\u7528 Google \u767B\u5F55",
    xcodexInvalidLogin: "\u90AE\u7BB1\u6216\u5BC6\u7801\u4E0D\u6B63\u786E\u3002\u5982\u679C\u4F60\u4F7F\u7528 Google \u6CE8\u518C\uFF0C\u8BF7\u9009\u62E9 Google \u767B\u5F55\uFF0C\u6216\u5148\u5728 Xcodex \u8BBE\u7F6E\u5BC6\u7801\u3002",
    browserLoginStart: "\u4F7F\u7528 Xcodex \u8D26\u53F7\u767B\u5F55",
    browserLoginOpen: "\u5728\u6D4F\u89C8\u5668\u4E2D\u767B\u5F55 \u2197",
    browserLoginWaiting: "\u7B49\u5F85\u6D4F\u89C8\u5668\u6388\u6743\u2026",
    browserHelp: "\u6D4F\u89C8\u5668\u6CA1\u6709\u6253\u5F00\uFF1F",
    copyLoginLink: "\u590D\u5236\u767B\u5F55\u94FE\u63A5",
    loginCopied: "\u5DF2\u590D\u5236",
    loginCopyFailed: "\u590D\u5236\u5931\u8D25\uFF0C\u8BF7\u4F7F\u7528\u4E0A\u65B9\u94FE\u63A5\u91CD\u65B0\u6253\u5F00\u6D4F\u89C8\u5668\u3002",
    browserReopen: "\u91CD\u65B0\u6253\u5F00\u6D4F\u89C8\u5668 \u2197",
    linkDevices: "\u8FDE\u63A5\u4F60\u7684\u8BBE\u5907",
    linkDevicesHint: "\u5728\u624B\u673A\u6216\u53E6\u4E00\u53F0\u7535\u8111\u4E0A\u7EE7\u7EED\u5F53\u524D\u4F1A\u8BDD\u3002",
    connectComputer: "\u8FDE\u63A5",
    installGuide: "\u5B89\u88C5\u4E0E\u5347\u7EA7\u6307\u5357",
    releaseHistory: "\u53D1\u5E03\u8BB0\u5F55",
    projectLicense: "\u9879\u76EE\u4E0E\u8BB8\u53EF",
    browserLoginCancel: "\u53D6\u6D88\u767B\u5F55",
    browserLoginExpired: "\u767B\u5F55\u5DF2\u8FC7\u671F\u6216\u53D6\u6D88\uFF0C\u8BF7\u91CD\u65B0\u53D1\u8D77\u3002",
    serverSavedLive: "\u670D\u52A1\u5668\u5730\u5740\u5DF2\u4FDD\u5B58\u5E76\u751F\u6548\u3002",
    saveServerBeforeLogin: "\u8BF7\u5148\u4FDD\u5B58\u670D\u52A1\u5668\u5730\u5740\uFF0C\u518D\u7EE7\u7EED\u767B\u5F55\u6216\u914D\u5BF9\u3002",
    pairingLoginTab: "DSH Go \u626B\u7801",
    pairingTitle: "\u4E0E DSH Go \u914D\u5BF9",
    pairingHint: `\u8BF7\u4F7F\u7528 DSH Go \u626B\u7801\u5E76\u5728\u624B\u673A\u4E0A\u786E\u8BA4\u3002
\u5F53\u524D\u4E3B\u673A\u4EC5\u88AB\u63A7\uFF0C\u5982\u9700\u8981\u4E3B\u63A7\u8BF7\u4F7F\u7528\u5176\u4ED6\u767B\u5F55\u65B9\u5F0F\u3002`,
    pairingHostOnly: "\u6B64\u6388\u6743\u4E3B\u673A\u53EA\u5141\u8BB8\u88AB\u63A7\uFF0C\u65E0\u6CD5\u63A7\u5236\u5176\u4ED6\u8BBE\u5907\u3002",
    pairingSaveServer: "\u8BF7\u5148\u4FDD\u5B58\u670D\u52A1\u5668\u5730\u5740\uFF0C\u518D\u5F00\u59CB\u914D\u5BF9\u3002",
    pairingScan: `\u8BF7\u4F7F\u7528 DSH Go \u626B\u7801\u5E76\u5728\u624B\u673A\u4E0A\u786E\u8BA4\u3002
\u5F53\u524D\u4E3B\u673A\u4EC5\u88AB\u63A7\uFF0C\u5982\u9700\u8981\u4E3B\u63A7\u8BF7\u4F7F\u7528\u5176\u4ED6\u767B\u5F55\u65B9\u5F0F\u3002`,
    pairingEnter: "\u8BF7\u6838\u5B9E\u7533\u8BF7\u624B\u673A",
    pairingComplete: "\u914D\u5BF9\u5B8C\u6210\uFF0CDSH Go \u73B0\u5728\u53EF\u4EE5\u8FDE\u63A5\u6B64 Host\u3002",
    pairingPending: "\u8BF7\u6062\u590D\u539F\u63D0\u4EA4\u7ED3\u679C\uFF0C\u4E0D\u8981\u66F4\u6362\u9A8C\u8BC1\u7801\u3002",
    pairingClosed: "\u914D\u5BF9\u5DF2\u7ED3\u675F\uFF0C\u8BF7\u91CD\u65B0\u751F\u6210\u4E8C\u7EF4\u7801\u3002",
    pairingQr: "DSH Go \u4E00\u6B21\u6027\u914D\u5BF9\u4E8C\u7EF4\u7801",
    pairingExpires: "\u5269\u4F59 {time}",
    pairingExpired: "\u5DF2\u8FC7\u671F",
    pairingCode: "\u624B\u673A\u663E\u793A\u7684 8 \u4F4D\u9A8C\u8BC1\u7801",
    pairingWarning: "\u4EC5\u5141\u8BB8\u63D0\u4EA4\u4E00\u6B21\u3002\u9A8C\u8BC1\u7801\u9519\u8BEF\u540E\uFF0C\u672C\u4E8C\u7EF4\u7801\u7ACB\u5373\u5931\u6548\uFF0C\u5FC5\u987B\u91CD\u65B0\u626B\u7801\u3002",
    pairingConfirm: "\u786E\u8BA4\u7ED1\u5B9A",
    pairingRetry: "\u6062\u590D\u539F\u63D0\u4EA4\u7ED3\u679C",
    pairingCancel: "\u53D6\u6D88\u914D\u5BF9",
    pairingStart: "\u751F\u6210\u914D\u5BF9\u4E8C\u7EF4\u7801",
    pairingBusy: "\u8BF7\u7A0D\u5019\u2026",
    pairingUnsupported: "\u5F53\u524D\u670D\u52A1\u5668\u4E0D\u652F\u6301\u8BBE\u5907\u626B\u7801\u914D\u5BF9\u3002",
    pairingError: `\u6682\u65F6\u65E0\u6CD5\u5B8C\u6210\u914D\u5BF9\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC\u3002
\u82E5\u5DF2\u63D0\u4EA4\u9A8C\u8BC1\u7801\uFF0C\u8BF7\u6062\u590D\u539F\u63D0\u4EA4\uFF0C\u4E0D\u8981\u66F4\u6362\u9A8C\u8BC1\u7801\u3002`,
    remoteTools: "\u6CE8\u5165 Remote Tools",
    remoteToolsHint: "\u5728\u4F1A\u8BDD\u4E2D\u6CE8\u5165 remote_* \u5DE5\u5177\u3002\u9ED8\u8BA4\u5F00\u542F\uFF1B\u4E0D\u9700\u8981\u65F6\u53EF\u5173\u95ED\uFF0C\u91CD\u542F Host \u540E\u751F\u6548\u3002",
    remoteToolsSaved: "Remote Tools \u8BBE\u7F6E\u5DF2\u4FDD\u5B58\u3002",
    debugLogging: "Debug \u65E5\u5FD7",
    debugLoggingHint: "\u5728 Host \u65E5\u5FD7\u4E2D\u8BB0\u5F55\u8BE6\u7EC6\u8FDE\u63A5\u8BCA\u65AD\uFF0C\u7ACB\u5373\u751F\u6548\uFF1B\u6392\u67E5\u5B8C\u6210\u540E\u53EF\u5173\u95ED\u3002",
    terminalRemote: "\u8FDC\u7A0B\u7EC8\u7AEF",
    terminalRemoteHint: "\u5141\u8BB8\u53D7\u4FE1\u4EFB\u7684 Remote \u8BBE\u5907\u4EE5\u6B64 Host \u7528\u6237\u8EAB\u4EFD\u8FD0\u884C\u4EA4\u4E92\u5F0F Shell\u3002\u9ED8\u8BA4\u5F00\u542F\uFF0C\u72EC\u7ACB\u4E8E Agent \u5BA1\u6279\uFF1B\u5207\u6362\u540E\u7ACB\u5373\u4FDD\u5B58\u5E76\u751F\u6548\u3002",
    terminalRemoteUnavailable: "\u8FDC\u7A0B\u7EC8\u7AEF\u4E0D\u53EF\u7528\u3002\u8BF7\u5728 Host \u7684 Remote \u8BBE\u7F6E\u4E2D\u5F00\u542F\u300C\u8FDC\u7A0B\u7EC8\u7AEF\u300D\uFF0C\u5F00\u5173\u4F1A\u7ACB\u5373\u751F\u6548\u3002",
    terminalSaved: "\u8FDC\u7A0B\u7EC8\u7AEF\u8BBE\u7F6E\u5DF2\u4FDD\u5B58\uFF0C\u7ACB\u5373\u751F\u6548\u3002",
    sidebarEntry: "\u4FA7\u680F\u5165\u53E3\u6837\u5F0F",
    sidebarEntryHint: "\u300C\u6807\u51C6\u300D\u628A Remote \u6309\u94AE\u7559\u5728\u4FA7\u680F\u5E95\u90E8\uFF1B\u300C\u7B80\u6D01\u300D\u628A\u5B83\u6536\u8FDB\u8D26\u53F7\u884C\u53F3\u4FA7\uFF0C\u53EA\u663E\u793A\u56FE\u6807\u3002\u5207\u6362\u540E\u7ACB\u5373\u751F\u6548\u3002",
    sidebarEntryStandard: "\u6807\u51C6",
    sidebarEntryCompact: "\u7B80\u6D01",
    sidebarEntrySaved: "\u4FA7\u680F\u5165\u53E3\u6837\u5F0F\u5DF2\u4FDD\u5B58\u3002",
    previewOpen: "\u9884\u89C8\u670D\u52A1",
    previewPort: "Host \u7AEF\u53E3",
    previewLocalOnly: "\u9884\u89C8\u9700\u8981 Desktop\uFF0C\u6216\u8FDE\u63A5\u5230\u672C\u673A Harness \u7684\u6D4F\u89C8\u5668\u3002",
    settings: "\u8BBE\u7F6E",
    pluginTitle: "Xagent",
    pluginDescription: "\u8FDE\u63A5\u5DE5\u4F5C\u7535\u8111\uFF0C\u4ECE\u624B\u673A\u7EE7\u7EED\u5DF2\u6709\u7684 Agent \u4F1A\u8BDD\u3002",
    openPluginSettings: "\u8FDC\u7A0B\u8BBE\u7F6E",
    expandSettings: "\u5C55\u5F00\u8BBE\u7F6E\uFF1A{name}",
    collapseSettings: "\u6536\u8D77\u8BBE\u7F6E\uFF1A{name}",
    unsaved: "\u672A\u4FDD\u5B58",
    associated: "\u5DF2\u6388\u6743",
    authorizationComplete: "\u5DF2\u5B8C\u6210\u6388\u6743",
    loadingSettings: "\u6B63\u5728\u52A0\u8F7D Xagent \u8BBE\u7F6E\u2026",
    mode: "\u6A21\u5F0F",
    pluginMode: "\u63D2\u4EF6\u6A21\u5F0F",
    host: "\u4E3B\u673A",
    client: "Client",
    authorization: "\u6388\u6743",
    accountLabel: "\u8D26\u53F7",
    account: "\u90AE\u7BB1\u5730\u5740",
    hostRegistrationCode: "\u4E00\u6B21\u6027\u8BBE\u5907\u6388\u6743\u7801",
    ownedDeviceAuthorization: "\u81EA\u6709\u8BBE\u5907",
    authorizedOn: "{role}\u5DF2\u7ECF\u5728 {serverUrl} \u5B8C\u6210\u6388\u6743\u3002",
    readOnly: "\u6B64 DSH profile \u4E0D\u63D0\u4F9B\u53EF\u5199\u7684\u7528\u6237\u8BBE\u7F6E\u3002",
    discard: "\u653E\u5F03\u4FEE\u6539",
    save: "\u4FDD\u5B58",
    saving: "\u4FDD\u5B58\u4E2D\u2026",
    signOut: "\u9000\u51FA\u6388\u6743",
    signingOut: "\u6B63\u5728\u9000\u51FA\u2026",
    hostName: "\u4E3B\u673A\u540D\u79F0",
    deviceId: "\u8BBE\u5907 ID",
    serverUrl: "Server \u5730\u5740",
    serverUrlHint: "\u7528\u4E8E\u8D26\u53F7\u6388\u6743\u548C\u52A0\u5BC6\u4E2D\u7EE7\u7684 HTTPS \u5730\u5740\u3002",
    serverSaved: "Server \u5730\u5740\u5DF2\u4FDD\u5B58\uFF0C\u91CD\u542F DSH \u540E\u751F\u6548\u3002",
    codexRemote: "Codex Remote",
    codexRemoteHint: "\u8FDE\u63A5\u8FD9\u53F0 Host \u4E0A\u7684 CodeX \u9879\u76EE\u3002",
    codexSaved: "Codex Remote \u8BBE\u7F6E\u5DF2\u4FDD\u5B58\uFF0C\u91CD\u542F DSH \u540E\u751F\u6548\u3002",
    cursorRemote: "Cursor ACP adapter\uFF08\u5B9E\u9A8C\u6027\uFF09",
    cursorRemoteHint: "\u4E3A Agent ACP gateway \u542F\u7528 Cursor `agent acp` backend\u3002\u9700\u672C\u673A\u5B8C\u6210 `agent login`\u3002\u4FEE\u6539\u540E\u9700\u91CD\u542F DSH \u751F\u6548\u3002",
    cursorSaved: "Cursor ACP adapter \u8BBE\u7F6E\u5DF2\u4FDD\u5B58\uFF0C\u91CD\u542F DSH \u540E\u751F\u6548\u3002",
    authorizeFromRemote: "\u767B\u5F55\u540E\u53EF\u7BA1\u7406\u5F53\u524D\u8BBE\u5907\uFF0C\u5E76\u8FDE\u63A5\u8D26\u53F7\u4E0B\u7684\u8FDC\u7A0B\u4E3B\u673A\u3002",
    signInAccount: "\u767B\u5F55\u8D26\u53F7",
    saveServerBeforeSignIn: "\u8BF7\u5148\u4FDD\u5B58 Server \u5730\u5740\uFF0C\u518D\u767B\u5F55\u8D26\u53F7\u3002",
    authorizationMethod: "\u6388\u6743\u65B9\u5F0F",
    accountPassword: "\u8D26\u53F7\u5BC6\u7801",
    registrationCode: "\u8BBE\u5907\u6388\u6743\u7801",
    registrationCodeHint: "\u767B\u5F55 Server \u7F51\u9875\u540E\u751F\u6210\uFF0C\u7528\u4E00\u6B21\u5373\u53EF\u8FDE\u63A5\u8FD9\u53F0\u8BBE\u5907\u3002",
    accountHint: "\u8D26\u53F7\u5FC5\u987B\u5C5E\u4E8E\u6240\u9009 Server\u3002",
    password: "\u5BC6\u7801",
    passwordHint: "\u5728\u624B\u673A\u548C\u7535\u8111\u4E0A\u4F7F\u7528\u540C\u4E00\u4E2A Xcodex \u8D26\u53F7\u3002",
    modeSavedNeedsAuthorization: "\u6A21\u5F0F\u5DF2\u4FDD\u5B58\u3002\u8FDE\u63A5\u524D\u8BF7\u5148\u6388\u6743 {role}\uFF1B\u5DF2\u6709\u6CE8\u518C\u4FE1\u606F\u5DF2\u4FDD\u7559\u3002",
    modeSavedReused: "\u6A21\u5F0F\u5DF2\u4FDD\u5B58\u5E76\u590D\u7528\u5DF2\u6709\u6CE8\u518C\u4FE1\u606F\u3002\u91CD\u542F Harness \u540E\u751F\u6548\u3002",
    modeSavedOwnedRole: "\u6A21\u5F0F\u5DF2\u4FDD\u5B58\uFF0C\u5E76\u5DF2\u81EA\u52A8\u6388\u6743\u6B64\u81EA\u6709\u8BBE\u5907\u3002\u91CD\u542F Harness \u540E\u751F\u6548\u3002",
    enterRegistrationCode: "\u8BF7\u8F93\u5165\u8BBE\u5907\u6388\u6743\u7801\u3002",
    enterAccountPassword: "\u8BF7\u8F93\u5165 Server \u8D26\u53F7\u548C\u5BC6\u7801\u3002",
    associationSaved: "\u5173\u8054\u6210\u529F\u3002\u91CD\u542F Harness \u540E\u751F\u6548\u3002",
    signedOut: "\u5DF2\u9000\u51FA\u8D26\u53F7\u5E76\u65AD\u5F00 Remote \u8FDE\u63A5\u3002",
    remoteRequestFailed: "\u8FDC\u7A0B\u6A21\u5F0F\u8BF7\u6C42\u5931\u8D25\u3002",
    remoteControlUnavailable: "Remote \u63D2\u4EF6\u63A7\u5236\u901A\u9053\u4ECD\u5728\u542F\u52A8\uFF1B\u5982\u679C\u4E00\u76F4\u4E0D\u53EF\u7528\uFF0C\u8BF7\u91CD\u542F DSH\u3002",
    identityCorrupted: "\u672C\u673A Remote \u8EAB\u4EFD\u6587\u4EF6\u635F\u574F\uFF0C\u8BF7\u5728\u8BBE\u7F6E\u4E2D\u91CD\u7F6E\u8EAB\u4EFD\u3002",
    credentialsCorrupted: "\u672C\u673A Remote \u767B\u5F55\u51ED\u636E\u5DF2\u635F\u574F\uFF0C\u8BF7\u5728\u8BBE\u7F6E\u4E2D\u9000\u51FA\u8D26\u53F7\u6216\u91CD\u7F6E\u8EAB\u4EFD\u3002",
    identityLocked: "\u672C\u673A Remote \u8EAB\u4EFD\u6B63\u88AB\u5176\u4ED6\u8FDB\u7A0B\u5360\u7528\uFF0C\u8BF7\u5B8C\u5168\u9000\u51FA\u5176\u4ED6 DSH \u5B9E\u4F8B\u540E\u91CD\u8BD5\u3002",
    storageConflict: "\u68C0\u6D4B\u5230\u51B2\u7A81\u6216\u65E0\u6CD5\u786E\u8BA4\u5F52\u5C5E\u7684\u65E7\u7248 Remote \u5B58\u50A8\u76EE\u5F55\uFF0C\u8BF7\u505C\u6B62\u6240\u6709 DSH \u5B9E\u4F8B\u540E\u624B\u52A8\u68C0\u67E5\u5904\u7406\u3002",
    storageConflictEntry: "\u68C0\u6D4B\u5230\u51B2\u7A81\u6216\u65E0\u6CD5\u786E\u8BA4\u5F52\u5C5E\u7684\u65E7\u7248 Remote \u5B58\u50A8\u76EE\u5F55\uFF0C\u53D1\u73B0\u5F02\u5E38\u6587\u4EF6\u201C{name}\u201D\u3002\u8BF7\u505C\u6B62\u6240\u6709 DSH \u5B9E\u4F8B\u540E\u624B\u52A8\u68C0\u67E5\u5904\u7406\u3002",
    retryStartup: "\u91CD\u8BD5\u542F\u52A8 Remote",
    retryStartupSuccess: "Remote \u5DF2\u6210\u529F\u542F\u52A8\u3002",
    resetIdentity: "\u91CD\u7F6E\u672C\u673A Remote \u8EAB\u4EFD",
    resetIdentityHint: "\u5F53\u672C\u673A\u8EAB\u4EFD\u5BC6\u94A5\u5BF9\u635F\u574F\u65F6\u91CD\u5EFA\u8EAB\u4EFD\u3002\u91CD\u7F6E\u540E\u9700\u8981\u91CD\u65B0\u767B\u5F55\u3002",
    resetIdentityConfirm: "\u786E\u5B9A\u8981\u91CD\u7F6E\u672C\u673A Remote \u8EAB\u4EFD\u5417\uFF1F\u91CD\u7F6E\u540E\u9700\u8981\u91CD\u65B0\u767B\u5F55\u3002",
    resetIdentitySuccess: "\u672C\u673A Remote \u8EAB\u4EFD\u5DF2\u91CD\u7F6E\u3002",
    resettingAction: "\u6B63\u5728\u91CD\u7F6E\u2026",
    remoteStartupFailed: "Remote \u63D2\u4EF6\u542F\u52A8\u5931\u8D25\u3002",
    switchTarget: "\u5207\u6362\u672C\u5730\u6216\u8FDC\u7A0B Harness",
    harnessTarget: "Harness \u76EE\u6807",
    close: "\u5173\u95ED",
    refreshRemote: "\u5237\u65B0\u8FDC\u7A0B\u4E3B\u673A",
    refreshRemoteShort: "\u5237\u65B0",
    local: "\u672C\u5730",
    remoteTarget: "\u8FDC\u7A0B \xB7 {name}",
    remoteHostMention: "Remote \xB7 {platform}",
    thisMachineLocal: "\u6B64\u8BBE\u5907\uFF08\u672C\u5730\uFF09",
    currentDevice: "\u5F53\u524D\u8BBE\u5907",
    noRemoteHosts: "\u5F53\u524D\u65E0\u53EF\u7528\u7684\u8FDC\u7A0B\u4E3B\u673A\u3002",
    online: "\u5728\u7EBF",
    offline: "\u79BB\u7EBF",
    thisDevice: "\u672C\u673A",
    rename: "\u91CD\u547D\u540D",
    removeDevice: "\u79FB\u9664",
    deviceManagement: "\u8BBE\u5907\u7BA1\u7406",
    refreshDevices: "\u5237\u65B0",
    deviceListLoading: "\u52A0\u8F7D\u8BBE\u5907\u5217\u8868\u2026",
    deviceListError: "\u52A0\u8F7D\u8BBE\u5907\u5217\u8868\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u670D\u52A1\u5668\u8FDE\u63A5\u540E\u91CD\u8BD5\u3002",
    noDevices: "\u8BE5\u8D26\u53F7\u4E0B\u6CA1\u6709\u5176\u4ED6\u8BBE\u5907\u3002",
    renameDevicePrompt: "\u5C06 {name} \u91CD\u547D\u540D\u4E3A\uFF1F",
    removeDeviceConfirm: "\u5C06 {name} \u4ECE\u8D26\u53F7\u79FB\u9664\uFF1F\u5B83\u5C06\u5931\u53BB\u5BF9\u672C\u8D26\u53F7\u6240\u6709\u4E3B\u673A\u7684\u8BBF\u95EE\u548C\u540E\u7EED\u63A8\u9001\u3002\u5DE5\u4F5C\u533A\u4E0E\u804A\u5929\u5386\u53F2\u4FDD\u7559\u3002",
    deviceActionRetry: "\u91CD\u8BD5",
    deviceActionFailed: "\u64CD\u4F5C\u5931\u8D25\uFF1A{error}\u3002\u8BBE\u5907\u5217\u8868\u672A\u6539\u52A8\uFF0C\u53EF\u91CD\u8BD5\u3002",
    phoneNotifications: "\u624B\u673A\u901A\u77E5",
    phoneNotificationsTitle: "\u5C06\u672C\u673A\u7684\u4EFB\u52A1\u901A\u77E5\u5230\u624B\u673A",
    phoneNotificationsHint: "\u5305\u62EC\u7535\u8111\u548C\u624B\u673A\u53D1\u8D77\u7684\u4EFB\u52A1\u3002\u5173\u95ED\u540E\uFF0C\u5DF2\u8DDF\u8E2A\u4EFB\u52A1\u7684\u5B9E\u65F6\u5361\u7247\u548C iPhone \u81EA\u8EAB\u7684\u901A\u77E5\u8BBE\u7F6E\u4ECD\u7136\u751F\u6548\u3002",
    phoneNotificationsNone: "\u8BE5\u8D26\u53F7\u8FD8\u6CA1\u6709\u767B\u5F55\u8FC7\u624B\u673A\u3002\u8BF7\u5148\u5728\u624B\u673A\u4E0A\u767B\u5F55\u5E76\u5141\u8BB8\u901A\u77E5\u3002",
    phoneNotificationsChoose: "\u53D1\u9001\u5230",
    phoneNotificationsEventApproval: "\u9700\u8981\u5BA1\u6279",
    phoneNotificationsEventQuestion: "\u9700\u8981\u56DE\u590D",
    phoneNotificationsEventDone: "\u5DF2\u5B8C\u6210",
    phoneNotificationsEventFailed: "\u5931\u8D25",
    phoneNotificationsSave: "\u4FDD\u5B58",
    phoneNotificationsSaveFailed: "\u4FDD\u5B58\u5931\u8D25\uFF1A{error}\u3002\u4F60\u7684\u7F16\u8F91\u5DF2\u4FDD\u7559\u3002",
    phoneNotificationsIneligible: "\u4FDD\u5B58\u5931\u8D25\uFF1A\u6709\u52FE\u9009\u7684\u624B\u673A\u4E0D\u5C5E\u4E8E\u672C\u8D26\u53F7\uFF0C\u6216\u8FD8\u6CA1\u6709\u767B\u5F55\u5E76\u5141\u8BB8\u901A\u77E5\u3002\u8BF7\u53D6\u6D88\u52FE\u9009\u8FD9\u4E9B\u624B\u673A\u540E\u91CD\u8BD5\u3002\u4F60\u7684\u7F16\u8F91\u5DF2\u4FDD\u7559\u3002",
    phoneNotificationsNotReady: " \u2014 \u6682\u65F6\u6536\u4E0D\u5230\u901A\u77E5\uFF1A\u8BF7\u5728\u8FD9\u53F0\u624B\u673A\u4E0A\u6253\u5F00\u5E94\u7528\u5E76\u5141\u8BB8\u901A\u77E5",
    phoneNotificationsLoaded: "\u901A\u77E5\u504F\u597D\u5DF2\u52A0\u8F7D\u3002",
    phoneNotificationsError: "\u52A0\u8F7D\u901A\u77E5\u504F\u597D\u5931\u8D25\uFF0C\u8BF7\u68C0\u67E5\u670D\u52A1\u5668\u8FDE\u63A5\u540E\u91CD\u8BD5\u3002",
    thisMachineHost: "\u5C06\u6B64\u8BBE\u5907\u4F5C\u4E3A\u8FDC\u7A0B Host",
    connected: "\u5DF2\u8FDE\u63A5",
    connectedAs: "\u5DF2\u4F7F\u7528 {account} \u8FDE\u63A5",
    connection: "\u8FDE\u63A5\u72B6\u6001",
    checkingConnection: "\u6B63\u5728\u68C0\u67E5\u8FDE\u63A5\u2026",
    connecting: "\u6B63\u5728\u8FDE\u63A5",
    reconnecting: "\u6B63\u5728\u91CD\u8FDE",
    lastActive: "\u6700\u540E\u6D3B\u8DC3\uFF1A{time}",
    neverConnected: "\u5C1A\u672A\u6210\u529F\u8FDE\u63A5\u8FC7\u3002",
    reconnect: "\u624B\u52A8\u91CD\u8FDE",
    reconnectingAction: "\u6B63\u5728\u91CD\u8FDE\u2026",
    reconnectStarted: "\u5DF2\u53D1\u8D77\u91CD\u8FDE\u3002",
    connectionAuthorizationExpired: "\u6388\u6743\u5DF2\u5931\u6548\uFF0C\u8BF7\u9000\u51FA\u6388\u6743\u540E\u91CD\u65B0\u8FDE\u63A5\u6B64 Host\u3002",
    connectionReplaced: "\u53E6\u4E00\u5B9E\u4F8B\u6B63\u5728\u4F7F\u7528\u6B64 Host \u8EAB\u4EFD\u3002\u8BF7\u505C\u6B62\u8BE5\u5B9E\u4F8B\uFF0C\u6216\u4F7F\u7528\u72EC\u7ACB\u7684 DSH_HOME \u540E\u91CD\u65B0\u8FDE\u63A5\u3002",
    connectionCredentialsBusy: "\u51ED\u636E\u5237\u65B0\u6B63\u5FD9\uFF0C\u4E3B\u673A\u5C06\u91CD\u8BD5\u3002\u53EA\u6709\u505C\u6B62\u6240\u6709\u5B9E\u4F8B\u540E\uFF0C\u624D\u80FD\u79FB\u9664\u65E7\u7248\u6B8B\u7559\u7684\u5237\u65B0\u9501\u3002",
    connectionDeviceRevoked: "\u6B64 Host \u5DF2\u5728 Server \u4E0A\u88AB\u64A4\u9500\uFF0C\u8BF7\u9000\u51FA\u6388\u6743\u540E\u91CD\u65B0\u8FDE\u63A5\u3002",
    connectionOwnershipRequired: "Server \u5DF2\u4E0D\u518D\u5C06\u6B64 Host \u8BC6\u522B\u4E3A\u5F53\u524D\u8D26\u53F7\u7684\u8BBE\u5907\u3002",
    connectionRateLimited: "Server \u8BF7\u6C42\u8FC7\u591A\uFF0C\u63D2\u4EF6\u5C06\u7EE7\u7EED\u81EA\u52A8\u91CD\u8BD5\u3002",
    connectionVersionMismatch: "Plugin \u4E0E Server \u7684\u534F\u8BAE\u7248\u672C\u4E0D\u517C\u5BB9\u3002",
    connectionInvalidResponse: "Server \u8FD4\u56DE\u4E86\u65E0\u6548\u7684\u63A7\u5236\u6D88\u606F\u3002",
    connectionReachability: "\u65E0\u6CD5\u8FDE\u63A5 Server\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC\u548C Server \u5730\u5740\u3002",
    connectionUnexpected: "\u8FDE\u63A5\u610F\u5916\u4E2D\u65AD\uFF0C\u63D2\u4EF6\u5C06\u7EE7\u7EED\u81EA\u52A8\u91CD\u8BD5\u3002",
    hostSignInHint: "\u767B\u5F55\u540E\u5728\u6240\u9009 Server \u4E0A\u6388\u6743\u6B64 Host\u3002",
    checkingHost: "\u6B63\u5728\u68C0\u67E5 Host \u6CE8\u518C\u72B6\u6001\u2026",
    hostUnavailable: "Host \u4E0D\u53EF\u7528\uFF1A{error}",
    serverAccountEmail: "Server \u8D26\u53F7\u90AE\u7BB1",
    serverAccountPassword: "Server \u8D26\u53F7\u5BC6\u7801",
    signInRegisterHost: "\u767B\u5F55\u5E76\u6CE8\u518C Host",
    signingIn: "\u6B63\u5728\u767B\u5F55\u2026",
    useRegistrationCode: "\u4F7F\u7528\u8FDE\u63A5\u7801",
    registering: "\u6B63\u5728\u6CE8\u518C\u2026",
    remoteEntry: "Remote",
    remoteTitle: "Xagent - \u8FDC\u7A0B\u5DE5\u4F5C\u53F0",
    remoteDescription: "\u9009\u62E9\u60F3\u8981\u8FDE\u63A5\u4E3B\u673A\u548C\u5DE5\u4F5C\u76EE\u5F55\u3002",
    starProject: "\u5F00\u6E90\u9879\u76EE\uFF0C\u6B22\u8FCEStar~",
    chooseHost: "\u4E3B\u673A",
    manageHosts: "\u7BA1\u7406\u8BBE\u5907",
    chooseDirectory: "\u5DE5\u4F5C\u76EE\u5F55",
    selectHostHint: "\u9009\u62E9\u4E00\u53F0\u5728\u7EBF\u4E3B\u673A\u4EE5\u6D4F\u89C8\u5176\u76EE\u5F55\u3002",
    emptyDirectory: "\u8FD9\u4E2A\u76EE\u5F55\u4E0B\u6CA1\u6709\u53EF\u89C1\u7684\u5B50\u76EE\u5F55\u3002",
    openWorkspace: "\u6253\u5F00\u5DE5\u4F5C\u533A",
    openingWorkspace: "\u6B63\u5728\u6253\u5F00\u2026",
    loadingDirectory: "\u6B63\u5728\u52A0\u8F7D\u76EE\u5F55\u2026",
    remoteProgressCheckingHost: "\u6B63\u5728\u68C0\u67E5 Host",
    remoteProgressCheckingHostDetail: "\u6B63\u5728\u67E5\u627E\u6240\u9009\u8BBE\u5907\u5E76\u786E\u8BA4\u662F\u5426\u5728\u7EBF\u3002",
    remoteProgressAuthorizingPeer: "\u6B63\u5728\u9A8C\u8BC1\u6388\u6743",
    remoteProgressAuthorizingPeerDetail: "\u6B63\u5728\u786E\u8BA4\u8D26\u53F7\u6210\u5458\u5173\u7CFB\u548C\u5DF2\u56FA\u5B9A\u7684 Host \u8EAB\u4EFD\u3002",
    remoteProgressOpeningChannel: "\u6B63\u5728\u5EFA\u7ACB\u52A0\u5BC6\u901A\u9053",
    remoteProgressOpeningChannelDetail: "\u4F9D\u6B21\u5C1D\u8BD5\u5C40\u57DF\u7F51\u3001P2P\u3001TURN\uFF0C\u5FC5\u8981\u65F6\u56DE\u843D\u5230 Relay\u3002",
    remoteProgressProbeLan: "\u6B63\u5728\u63A2\u6D4B\u5C40\u57DF\u7F51",
    remoteProgressProbeLanDetail: "\u68C0\u67E5\u5F53\u524D\u8BBE\u5907\u662F\u5426\u80FD\u901A\u8FC7\u672C\u5730\u7F51\u7EDC\u76F4\u8FDE Host\u3002",
    remoteProgressProbeP2p: "\u6B63\u5728\u63A2\u6D4B P2P",
    remoteProgressProbeP2pDetail: "\u68C0\u67E5\u5F53\u524D\u8BBE\u5907\u548C Host \u4E4B\u95F4\u7684\u4E92\u8054\u7F51\u76F4\u8FDE\u5019\u9009\u8DEF\u5F84\u3002",
    remoteProgressProbeTurn: "\u6B63\u5728\u63A2\u6D4B TURN",
    remoteProgressProbeTurnDetail: "\u68C0\u67E5\u53D7\u9650\u7F51\u7EDC\u4E0B\u53EF\u7528\u7684 TURN \u4E2D\u7EE7\u8DEF\u5F84\u3002",
    remoteProgressProbeRelay: "\u6B63\u5728\u51C6\u5907 Relay",
    remoteProgressProbeRelayDetail: "\u5982\u679C\u76F4\u8FDE\u8DEF\u5F84\u672A\u6253\u5F00\uFF0C\u5C06\u56DE\u843D\u5230\u52A0\u5BC6\u7684 Server Relay\u3002",
    remoteProgressTryingPrefix: "\u6B63\u5728\u5C1D\u8BD5 ",
    remoteProgressUsingPrefix: "\u5DF2\u8FDE\u63A5 ",
    remoteProgressLoadingWorkspaces: "\u6B63\u5728\u52A0\u8F7D\u5DE5\u4F5C\u533A",
    remoteProgressLoadingWorkspacesDetail: "\u901A\u8FC7\u96A7\u9053\u8BFB\u53D6\u8FDC\u7AEF Harness \u5DE5\u4F5C\u533A\u5217\u8868\u3002",
    remoteProgressSwitchingWorkspace: "\u6B63\u5728\u5207\u6362\u754C\u9762",
    remoteProgressSwitchingWorkspaceDetail: "\u6B63\u5728\u628A\u8FDC\u7AEF\u5DE5\u4F5C\u533A\u4EA4\u7ED9\u672C\u5730 Harness UI\u3002",
    remoteProgressReady: "\u5DF2\u5C31\u7EEA",
    remoteProgressReadyDetail: "\u8FDC\u7AEF Host \u5DF2\u8FDE\u63A5\uFF0C\u7AEF\u5230\u7AEF\u52A0\u5BC6\u5DF2\u5EFA\u7ACB\u3002",
    backToHosts: "\u9009\u62E9\u5176\u4ED6\u4E3B\u673A",
    currentDirectory: "\u5DF2\u9009\u76EE\u5F55",
    directoryTruncated: "\u76EE\u5F55\u5185\u5BB9\u8F83\u591A\uFF0C\u76EE\u524D\u53EA\u663E\u793A\u4E86\u4E00\u90E8\u5206\u3002",
    pluginVersion: "\u63D2\u4EF6 {version}",
    harnessVersion: "Harness {version}",
    updateAvailable: "\u2B06 Remote {latest} \u53EF\u7528\uFF08\u5F53\u524D {current}\uFF09",
    updateShort: "\u2B06 {version}",
    updateAvailableShort: "{version} \u53EF\u7528",
    updateBadge: "\u6709\u53EF\u7528\u66F4\u65B0",
    updateAvailableTag: "\u2B06 \u53EF\u66F4\u65B0",
    selfUpdateButton: "\u66F4\u65B0",
    selfUpdateChecking: "\u68C0\u67E5\u4E2D\u2026",
    selfUpdateUpToDate: "\u5DF2\u662F\u6700\u65B0\u7248",
    selfUpdateNotChecked: "\u68C0\u67E5\u66F4\u65B0",
    updateConfirmPrompt: "\u66F4\u65B0\u5230 {latest}\uFF1F\uFF08\u5F53\u524D {current}\uFF09",
    updateCheckTitle: "\u70B9\u51FB{label}",
    selfUpdateInstalling: "\u5B89\u88C5\u4E2D\u2026",
    selfUpdateAwaitingRestart: "\u91CD\u542F\u540E\u751F\u6548",
    selfUpdateActive: "\u5DF2\u66F4\u65B0",
    selfUpdateFailed: "\u66F4\u65B0\u5931\u8D25",
    existingWorkspaces: "DSH \u5DE5\u4F5C\u533A",
    remotePathPlaceholder: "/home/user/project",
    remotePathHint: "\u8F93\u5165\u6240\u9009\u4E3B\u673A\u4E0A\u7684\u7EDD\u5BF9\u76EE\u5F55\u8DEF\u5F84\u3002",
    noRemoteWorkspaces: "\u8FD9\u53F0\u4E3B\u673A\u8FD8\u6CA1\u6709\u5DE5\u4F5C\u533A\uFF0C\u70B9\u51FB + \u6DFB\u52A0\u3002",
    activeRemote: "{name}",
    exitRemote: "\u9000\u51FA",
    addRemoteWorkspace: "\u6DFB\u52A0\u8FDC\u7A0B\u5DE5\u4F5C\u533A",
    addCodexWorkspace: "\u6DFB\u52A0 CodeX \u5DE5\u4F5C\u533A",
    addCursorWorkspace: "\u6DFB\u52A0 Cursor \u5DE5\u4F5C\u533A",
    addAntigravityWorkspace: "\u6DFB\u52A0 Antigravity \u5DE5\u4F5C\u533A",
    addPiWorkspace: "\u6DFB\u52A0 Pi \u5DE5\u4F5C\u533A",
    addOpencodeWorkspace: "\u6DFB\u52A0 OpenCode \u5DE5\u4F5C\u533A",
    addClaudeWorkspace: "\u6DFB\u52A0 Claude \u5DE5\u4F5C\u533A",
    addHermesWorkspace: "\u6DFB\u52A0 Hermes \u5DE5\u4F5C\u533A",
    noCodexWorkspaces: "\u8FD8\u6CA1\u6709 CodeX \u5DE5\u4F5C\u533A\u3002",
    noCursorWorkspaces: "\u8FD8\u6CA1\u6709 Cursor \u5DE5\u4F5C\u533A\u3002\u6DFB\u52A0\u9879\u76EE\u76EE\u5F55\u5373\u53EF\u5F00\u59CB\u3002",
    noAntigravityWorkspaces: "\u8FD8\u6CA1\u6709 Antigravity \u5DE5\u4F5C\u533A\u3002\u6DFB\u52A0\u9879\u76EE\u76EE\u5F55\u5373\u53EF\u5F00\u59CB\u3002",
    noPiWorkspaces: "\u8FD8\u6CA1\u6709 Pi \u5DE5\u4F5C\u533A\u3002\u6DFB\u52A0\u9879\u76EE\u76EE\u5F55\u5373\u53EF\u5F00\u59CB\u3002",
    noOpencodeWorkspaces: "\u8FD8\u6CA1\u6709 OpenCode \u5DE5\u4F5C\u533A\u3002\u6DFB\u52A0\u9879\u76EE\u76EE\u5F55\u5373\u53EF\u5F00\u59CB\u3002",
    noClaudeWorkspaces: "\u8FD8\u6CA1\u6709 Claude \u5DE5\u4F5C\u533A\u3002\u6DFB\u52A0\u9879\u76EE\u76EE\u5F55\u5373\u53EF\u5F00\u59CB\u3002",
    noHermesWorkspaces: "\u8FD8\u6CA1\u6709 Hermes \u5DE5\u4F5C\u533A\u3002\u6DFB\u52A0\u9879\u76EE\u76EE\u5F55\u5373\u53EF\u5F00\u59CB\u3002",
    cancelAddWorkspace: "\u53D6\u6D88",
    confirmAddWorkspace: "\u786E\u8BA4\u5E76\u6253\u5F00",
    showAllWorkspaces: "\u663E\u793A\u5168\u90E8 DSH \u5DE5\u4F5C\u533A",
    showAllCodexWorkspaces: "\u663E\u793A\u5168\u90E8 CodeX \u5DE5\u4F5C\u533A",
    showAllCursorWorkspaces: "\u663E\u793A\u5168\u90E8 Cursor \u5DE5\u4F5C\u533A",
    showAllAntigravityWorkspaces: "\u663E\u793A\u5168\u90E8 Antigravity \u5DE5\u4F5C\u533A",
    showAllPiWorkspaces: "\u663E\u793A\u5168\u90E8 Pi \u5DE5\u4F5C\u533A",
    showAllOpencodeWorkspaces: "\u663E\u793A\u5168\u90E8 OpenCode \u5DE5\u4F5C\u533A",
    showAllClaudeWorkspaces: "\u663E\u793A\u5168\u90E8 Claude \u5DE5\u4F5C\u533A",
    showAllHermesWorkspaces: "\u663E\u793A\u5168\u90E8 Hermes \u5DE5\u4F5C\u533A",
    remoteModeLabel: "\u8FDC\u7A0B\u6A21\u5F0F \xB7 {name}",
    remoteNetworkP2p: "P2P",
    remoteNetworkTurn: "TURN",
    remoteNetworkRelay: "\u4E2D\u7EE7",
    remoteNetworkLan: "\u5C40\u57DF\u7F51",
    remoteNetworkOffline: "\u5DF2\u65AD\u5F00",
    clientSignInAgain: "\u6388\u6743\u5DF2\u5931\u6548 \xB7 \u91CD\u65B0\u767B\u5F55",
    remoteLinkEncrypted: "\u7AEF\u5230\u7AEF\u52A0\u5BC6",
    connectionRouteTitle: "\u8FDE\u63A5\u7EBF\u8DEF",
    connectionRouteFrom: "\u8D77\u70B9",
    connectionRouteVia: "\u7ECF\u8FC7",
    connectionRouteTo: "\u7EC8\u70B9",
    connectionRouteCurrentDevice: "\u5F53\u524D\u8BBE\u5907",
    connectionRouteLan: "\u540C\u4E00\u5C40\u57DF\u7F51",
    connectionRouteP2p: "\u4E92\u8054\u7F51\u76F4\u8FDE",
    connectionRouteTurn: "TURN \u4E2D\u7EE7\u670D\u52A1",
    connectionRouteRelay: "Remote Server",
    connectionRouteHost: "\u8FD0\u884C Harness \u7684\u5DE5\u4F5C\u7535\u8111",
    connectionRouteLanDetail: "\u5728\u672C\u5730\u7F51\u7EDC\u4E2D\u76F4\u63A5\u4F20\u8F93",
    connectionRouteP2pDetail: "\u901A\u8FC7\u4E92\u8054\u7F51\u76F4\u63A5\u4F20\u8F93",
    connectionRouteTurnDetail: "\u901A\u8FC7 TURN \u670D\u52A1\u8F6C\u53D1\u52A0\u5BC6\u6570\u636E",
    connectionRouteRelayDetail: "\u901A\u8FC7 Remote Server \u8F6C\u53D1\u52A0\u5BC6\u6570\u636E",
    connectionRouteEncrypted: "\u7EBF\u8DEF\u4E0A\u7684\u4E1A\u52A1\u6570\u636E\u4FDD\u6301\u7AEF\u5230\u7AEF\u52A0\u5BC6\u3002",
    connectionDetailsConnection: "\u8FDE\u63A5",
    connectionDetailsWebRtc: "\u7F51\u7EDC\u8BE6\u60C5 \xB7 WebRTC / ICE",
    connectionId: "\u8FDE\u63A5\u7F16\u53F7",
    connectedAt: "\u5EFA\u7ACB\u65F6\u95F4",
    preferredTransports: "\u5C1D\u8BD5\u987A\u5E8F",
    controlChannel: "\u63A7\u5236\u901A\u9053",
    controlAddress: "\u63A7\u5236\u5730\u5740",
    serverUnavailableError: "\u670D\u52A1\u6682\u4E0D\u53EF\u7528\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002",
    connectionHoldCountdown: "\u8FDE\u63A5\u5269\u4F59 {seconds} \u79D2",
    serverUnavailableCountdown: "\u670D\u52A1\u4E0D\u53EF\u7528 \xB7 \u8FDE\u63A5\u5269\u4F59 {seconds} \u79D2",
    unavailable: "\u4E0D\u53EF\u7528",
    serverUnavailableShort: "\u670D\u52A1\u4E0D\u53EF\u7528",
    serverUnavailable: "Server \u6682\u4E0D\u53EF\u7528\uFF0C\u6B63\u5728\u91CD\u8FDE\u3002",
    serverUnavailableConnected: "Server \u6682\u4E0D\u53EF\u7528\uFF0C\u8BBE\u5907\u901A\u4FE1\u6B63\u5E38\uFF0C\u6B63\u5728\u91CD\u8FDE\u3002",
    serverLeaseExpiring: "\u8FDE\u63A5\u5C06\u5728 {seconds} \u79D2\u540E\u5931\u6548\u3002",
    serverRestored: "Server \u5DF2\u6062\u590D\u3002",
    serverLinkDisconnected: "\u8FDE\u63A5\u5DF2\u65AD\u5F00\u3002",
    controlStateConnecting: "\u8FDE\u63A5\u4E2D",
    controlStateOpen: "\u5DF2\u8FDE\u63A5",
    controlStateClosing: "\u6B63\u5728\u5173\u95ED",
    controlStateClosed: "\u5DF2\u5173\u95ED",
    peerState: "\u8FDE\u63A5\u72B6\u6001",
    dataChannel: "DataChannel",
    localCandidate: "\u672C\u5730\u5019\u9009",
    remoteCandidate: "\u8FDC\u7AEF\u5019\u9009",
    localAddress: "\u672C\u5730\u5730\u5740",
    remoteAddress: "\u8FDC\u7AEF\u5730\u5740",
    networkProtocol: "\u4F20\u8F93\u534F\u8BAE",
    relayProtocol: "TURN \u534F\u8BAE",
    roundTripTime: "\u5F80\u8FD4\u65F6\u5EF6",
    availableBitrate: "\u53EF\u7528\u4E0A\u884C\u5E26\u5BBD",
    bytesSent: "WebRTC \u5DF2\u53D1\u9001",
    bytesReceived: "WebRTC \u5DF2\u63A5\u6536",
    notProvided: "\u672A\u63D0\u4F9B",
    candidateHost: "\u672C\u5730\u5730\u5740 \xB7 host",
    candidateSrflx: "\u516C\u7F51\u5730\u5740 \xB7 srflx",
    candidatePrflx: "\u5BF9\u7AEF\u5730\u5740 \xB7 prflx",
    candidateRelay: "TURN \u5730\u5740 \xB7 relay",
    openLocalWorkspaces: "\u6253\u5F00\u672C\u5730\u5DE5\u4F5C\u533A",
    clientSignInHint: "\u767B\u5F55 Server \u540E\u5373\u53EF\u67E5\u770B\u81EA\u5DF1\u7684\u8FDC\u7AEF\u4E3B\u673A\u3002",
    signInClient: "Xagent\uFF1A",
    signInClientDescription: "\u4E00\u6B21\u8FDE\u63A5\uFF0C\u968F\u65F6\u53EF\u7528\u3002",
    startSignIn: "\u5F00\u59CB\u767B\u5F55",
    allowControlCurrentDevice: "\u5141\u8BB8\u63A7\u5236\u672C\u673A",
    allowControlDevice: "\u5141\u8BB8\u63A7\u5236\u672C\u673A",
    connectedClientCount: "{count} \u53F0\u5DF2\u8FDE\u63A5",
    checkAcp: "\u68C0\u6D4B\u540E\u7AEF",
    checkingAcp: "\u6B63\u5728\u68C0\u6D4B ACP\u2026",
    acpAvailable: "ACP \u53EF\u7528",
    acpUnavailable: "ACP \u4E0D\u53EF\u7528",
    agentBackends: "\u66F4\u591A Coding Agent",
    acpDocumentation: "\u8BE6\u7EC6\u8BF7\u67E5\u9605\u3002",
    acpHint: "\u901A\u8FC7 ACP \u7EDF\u4E00\u63A5\u5165\uFF0C",
    acpCheckPassed: "\u68C0\u6D4B\u901A\u8FC7",
    acpCheckFailed: "\u68C0\u6D4B\u5931\u8D25",
    installOrConfigureAcp: "\u4E00\u952E\u914D\u7F6E/\u5B89\u88C5",
    configureAcp: "\u81EA\u52A8\u626B\u63CF\u914D\u7F6E",
    installAcp: "\u4E00\u952E\u5B89\u88C5\u914D\u7F6E",
    installingAcp: "\u6B63\u5728\u914D\u7F6E\u2026",
    acpConfiguredNotice: "\u5DF2\u81EA\u52A8\u5B9A\u4F4D\u5E76\u542F\u7528 ACP \u540E\u7AEF\u3002",
    acpInstalledNotice: "\u5DF2\u5B8C\u6210\u9759\u9ED8\u5B89\u88C5\u5E76\u81EA\u52A8\u542F\u7528\u3002",
    acpDownloadRequired: "\u8BF7\u5148\u4E0B\u8F7D\u5B89\u88C5 {backend}\uFF1A{url}",
    addAcp: "\u6DFB\u52A0 ACP",
    acpName: "\u670D\u52A1\u540D\u79F0",
    acpCommand: "\u542F\u52A8\u547D\u4EE4",
    acpArguments: "\u547D\u4EE4\u53C2\u6570",
    removeAcp: "\u79FB\u9664",
    currentConnectedDevices: "\u5F53\u524D\u8FDE\u63A5\u7684\u8BBE\u5907",
    noConnectedClients: "\u76EE\u524D\u6CA1\u6709\u8BBE\u5907\u8FDE\u63A5\u5230\u8FD9\u53F0\u4E3B\u673A\u3002",
    unknownDevice: "\u672A\u77E5\u8BBE\u5907",
    exitRemoteAccount: "\u9000\u51FA\u8D26\u53F7",
    githubLogin: "GitHub \u626B\u7801",
    providerLogin: "{provider} \u626B\u7801",
    scanWithProvider: "\u4F7F\u7528 {provider} \u626B\u7801\u767B\u5F55",
    loadingLoginProviders: "\u6B63\u5728\u83B7\u53D6\u767B\u5F55\u65B9\u5F0F\u2026",
    retryLoginProviders: "\u91CD\u65B0\u83B7\u53D6\u767B\u5F55\u65B9\u5F0F",
    serverApplied: "Server \u5730\u5740\u5DF2\u751F\u6548\u3002",
    noLoginProviders: "\u6682\u65E0\u53EF\u7528\u7684\u626B\u7801\u767B\u5F55\u65B9\u5F0F\uFF0C\u8BF7\u4F7F\u7528\u90AE\u7BB1\u548C\u5BC6\u7801\u3002",
    zhihuLogin: "\u77E5\u4E4E\u626B\u7801",
    scanWithGitHub: "\u4F7F\u7528 GitHub \u626B\u7801\u767B\u5F55",
    scanWithZhihu: "\u4F7F\u7528\u77E5\u4E4E\u626B\u7801\u767B\u5F55",
    openInBrowser: "\u5728\u6D4F\u89C8\u5668\u4E2D\u7EE7\u7EED",
    scanLoginHint: "\u8BF7\u5728\u624B\u673A\u4E0A\u5B8C\u6210\u6388\u6743\uFF0C\u6B64\u7A97\u53E3\u4F1A\u81EA\u52A8\u7EE7\u7EED\u3002",
    currentServiceAddress: "\u6388\u6743\u670D\u52A1\u57DF\u540D\uFF1A",
    editServiceAddress: "\u4FEE\u6539\u670D\u52A1\u5730\u5740",
    restoreDefaultServiceAddress: "\u6062\u590D\u9ED8\u8BA4",
    cancelServiceAddressEdit: "\u53D6\u6D88",
    accountPasswordLogin: "\u8D26\u53F7\u5BC6\u7801",
    qrLoginExpired: "\u4E8C\u7EF4\u7801\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u5237\u65B0\u540E\u91CD\u8BD5\u3002",
    refreshQrCode: "\u5237\u65B0\u4E8C\u7EF4\u7801",
    codexVirtualWorkspace: "CodeX \u5DE5\u4F5C\u533A",
    cursorVirtualWorkspace: "Cursor \u5DE5\u4F5C\u533A",
    antigravityVirtualWorkspace: "Antigravity \u5DE5\u4F5C\u533A",
    piVirtualWorkspace: "Pi \u5DE5\u4F5C\u533A",
    opencodeVirtualWorkspace: "OpenCode \u5DE5\u4F5C\u533A",
    claudeVirtualWorkspace: "Claude \u5DE5\u4F5C\u533A",
    hermesVirtualWorkspace: "Hermes \u5DE5\u4F5C\u533A",
    codexVirtualSessions: "Sessions"
  };

  // packages/plugin/src/client/server-notice.ts
  function createServerNotice(React) {
    return function(props) {
      let { offline, linked, expiresAt, t } = props, wasOffline = React.useRef(!1), hadLink = React.useRef(linked), [restored, setRestored] = React.useState(!1), [now, setNow] = React.useState(Date.now());
      React.useEffect(() => {
        if (linked && (hadLink.current = !0), offline) {
          wasOffline.current = !0, setRestored(!1), setNow(Date.now());
          let timer2 = setInterval(() => setNow(Date.now()), 1e3);
          return () => clearInterval(timer2);
        }
        if (!wasOffline.current) return;
        wasOffline.current = !1, setRestored(!0);
        let timer = setTimeout(() => setRestored(!1), 4e3);
        return () => clearTimeout(timer);
      }, [offline, linked]);
      let seconds = expiresAt === void 0 ? void 0 : Math.max(0, Math.ceil((expiresAt - now) / 1e3)), lost = hadLink.current && (!linked || offline && seconds === 0), text = props.compact ? lost ? t("serverLinkDisconnected") : offline ? linked && seconds !== void 0 ? t("serverUnavailableCountdown", { seconds }) : t("serverUnavailableShort") : linked ? t("remoteLinkEncrypted") : void 0 : lost ? t("serverLinkDisconnected") : offline && linked && seconds !== void 0 ? t(props.countdownOnly ? "connectionHoldCountdown" : "serverUnavailableCountdown", { seconds }) : offline ? t("serverUnavailableShort") : restored ? t("serverRestored") : void 0;
      return text === void 0 ? null : React.createElement("span", {
        className: props.compact && !offline && !lost ? "xcodexRemoteEncrypted" : `xcodexRemoteServerNotice${lost ? " isError" : offline ? " isWarning" : " isRestored"}`,
        role: "status",
        "aria-live": "polite"
      }, text, lost && props.onReconnect ? React.createElement("button", {
        type: "button",
        onClick: props.onReconnect
      }, t("reconnect")) : null);
    };
  }

  // packages/plugin/src/client/header.ts
  function createRemoteSessionHeaderAction(React, portal) {
    let ServerNotice = createServerNotice(React);
    function RemoteSessionHeaderAction(props) {
      let { t } = props, status = React.useSyncExternalStore(
        props.statusFeed.subscribe,
        props.statusFeed.getSnapshot,
        props.statusFeed.getSnapshot
      ), [busy, setBusy] = React.useState(!1), [routeOpen, setRouteOpen] = React.useState(!1), [hostReference, setHostReference] = React.useState(void 0);
      React.useEffect(() => {
        let onReference = (event) => {
          let detail = event.detail;
          detail === null || typeof detail != "object" || typeof detail.label != "string" || typeof detail.platform != "string" || typeof detail.deviceId != "string" || typeof detail.invocation != "string" || setHostReference(detail);
        };
        return window.addEventListener("xcodex-remote-host-reference", onReference), () => window.removeEventListener("xcodex-remote-host-reference", onReference);
      }, []), React.useEffect(() => {
        if (status?.mode === "remote")
          return hideLocalSessionActions();
      }, [status?.mode]), React.useEffect(() => (document.documentElement.classList.toggle(
        "xcodexRemoteCodexTargetActive",
        status?.mode === "remote" && status.backend === "codex"
      ), document.documentElement.classList.toggle(
        "xcodexRemoteCursorTargetActive",
        status?.mode === "remote" && status.backend === "cursor"
      ), document.documentElement.classList.toggle(
        "xcodexRemoteAntigravityTargetActive",
        status?.mode === "remote" && status.backend === "antigravity"
      ), document.documentElement.classList.toggle(
        "xcodexRemotePiTargetActive",
        status?.mode === "remote" && status.backend === "pi"
      ), document.documentElement.classList.toggle(
        "xcodexRemoteOpencodeTargetActive",
        status?.mode === "remote" && status.backend === "opencode"
      ), () => {
        document.documentElement.classList.remove("xcodexRemoteCodexTargetActive"), document.documentElement.classList.remove("xcodexRemoteCursorTargetActive"), document.documentElement.classList.remove("xcodexRemoteAntigravityTargetActive"), document.documentElement.classList.remove("xcodexRemotePiTargetActive"), document.documentElement.classList.remove("xcodexRemoteOpencodeTargetActive");
      }), [status?.mode, status?.backend]), React.useEffect(() => {
        if (!routeOpen) return;
        let closeOnEscape = (event) => {
          event.key === "Escape" && setRouteOpen(!1);
        };
        return document.addEventListener("keydown", closeOnEscape), () => document.removeEventListener("keydown", closeOnEscape);
      }, [routeOpen]);
      let renderHostReference = () => hostReference === void 0 ? null : renderBodyPortal(portal, React.createElement(
        "aside",
        { className: "xcodexRemoteHostReferencePanel", role: "dialog", "aria-label": "Remote Host" },
        React.createElement(
          "header",
          null,
          React.createElement("strong", null, "Remote Host"),
          React.createElement("button", { type: "button", "aria-label": t("close"), onClick: () => setHostReference(void 0) }, "\xD7")
        ),
        React.createElement(
          "dl",
          null,
          React.createElement("div", null, React.createElement("dt", null, "\u540D\u79F0"), React.createElement("dd", null, hostReference.label)),
          React.createElement("div", null, React.createElement("dt", null, "\u7CFB\u7EDF"), React.createElement("dd", null, hostReference.platform)),
          React.createElement("div", null, React.createElement("dt", null, "\u8BBE\u5907 ID"), React.createElement("dd", { className: "isMono" }, hostReference.deviceId)),
          React.createElement("div", null, React.createElement("dt", null, "\u8C03\u7528\u5185\u5BB9"), React.createElement("dd", { className: "isMono" }, hostReference.invocation))
        )
      ));
      if (status?.mode !== "remote") return renderHostReference();
      let exit = async () => {
        setBusy(!0);
        try {
          await props.control("mode.set", { mode: "local" }), window.location.reload();
        } finally {
          setBusy(!1);
        }
      }, transport = status.network?.webRtc?.mode ?? status.transport ?? "Disconnected", networkLabel = t(transport === "P2P" ? "remoteNetworkP2p" : transport === "TURN" ? "remoteNetworkTurn" : transport === "Relay" ? "remoteNetworkRelay" : transport === "LAN" ? "remoteNetworkLan" : "remoteNetworkOffline"), networkOnline = status.connected === !0 && transport !== "Disconnected", routeVia = t(transport === "P2P" ? "connectionRouteP2p" : transport === "TURN" ? "connectionRouteTurn" : transport === "Relay" ? "connectionRouteRelay" : "connectionRouteLan"), routeViaDetail = t(transport === "P2P" ? "connectionRouteP2pDetail" : transport === "TURN" ? "connectionRouteTurnDetail" : transport === "Relay" ? "connectionRouteRelayDetail" : "connectionRouteLanDetail"), network = status.network, webRtc = network?.webRtc, controlStateLabel = network?.controlChannelState === "connecting" ? t("controlStateConnecting") : network?.controlChannelState === "open" ? t("controlStateOpen") : network?.controlChannelState === "closing" ? t("controlStateClosing") : t("controlStateClosed"), detailValue = (value) => value === void 0 || value === "" ? t("notProvided") : String(value), candidateLabel = (value) => value === "host" ? t("candidateHost") : value === "srflx" ? t("candidateSrflx") : value === "prflx" ? t("candidatePrflx") : value === "relay" ? t("candidateRelay") : detailValue(value), fact = (label, value, mono = !1) => React.createElement(
        "div",
        null,
        React.createElement("dt", null, label),
        React.createElement("dd", { className: mono ? "isMono" : void 0, title: mono ? value : void 0 }, value)
      );
      return React.createElement(
        "div",
        { className: "xcodexRemoteSessionHeader", role: "status" },
        React.createElement("svg", {
          viewBox: "0 0 24 24",
          fill: "none",
          stroke: "currentColor",
          strokeWidth: 1.7,
          strokeLinecap: "round",
          strokeLinejoin: "round",
          "aria-hidden": !0
        }, React.createElement("rect", { x: 3, y: 4, width: 18, height: 13, rx: 2 }), React.createElement("path", { d: "M8 21h8M12 17v4" })),
        React.createElement("span", { className: "xcodexRemoteSessionTarget" }, t("remoteModeLabel", { name: status.target?.name ?? t("host") })),
        status.clientAuthRequired ? React.createElement("button", {
          type: "button",
          className: "xcodexRemoteNetwork isOffline",
          onClick: props.onSignIn
        }, t("clientSignInAgain")) : React.createElement("button", {
          type: "button",
          className: `xcodexRemoteNetwork${networkOnline ? " isOnline" : " isOffline"}`,
          title: networkLabel,
          "aria-haspopup": "dialog",
          "aria-expanded": routeOpen,
          onClick: () => setRouteOpen((value) => !value)
        }, React.createElement("i", { "aria-hidden": !0 }), networkLabel),
        React.createElement(ServerNotice, {
          compact: !0,
          offline: network !== void 0 && network.controlChannelState !== "open",
          linked: networkOnline,
          expiresAt: network?.recoveryExpiresAt,
          t
        }),
        renderHostReference(),
        React.createElement("button", { type: "button", className: "xcodexRemoteHeaderExitLink", disabled: busy, onClick: () => void exit() }, t("exitRemote")),
        !routeOpen || !networkOnline ? null : renderBodyPortal(portal, React.createElement("div", {
          className: "xcodexRemoteRouteBackdrop",
          role: "presentation",
          onMouseDown: (event) => {
            event.target === event.currentTarget && setRouteOpen(!1);
          }
        }, React.createElement(
          "section",
          {
            className: "xcodexRemoteRoutePanel",
            role: "dialog",
            "aria-label": t("connectionRouteTitle")
          },
          React.createElement(
            "header",
            null,
            React.createElement("strong", null, t("connectionRouteTitle")),
            React.createElement("button", { type: "button", "aria-label": t("close"), onClick: () => setRouteOpen(!1) }, "\xD7")
          ),
          React.createElement(ServerNotice, {
            offline: network !== void 0 && network.controlChannelState !== "open",
            linked: networkOnline,
            expiresAt: network?.recoveryExpiresAt,
            t,
            onReconnect: () => {
              props.control("mode.set", { mode: "remote", targetDeviceId: status.target?.deviceId }).catch(() => {
              });
            }
          }),
          React.createElement(
            "ol",
            null,
            React.createElement(
              "li",
              null,
              React.createElement("small", null, t("connectionRouteFrom")),
              React.createElement("strong", null, network?.local.name ?? t("connectionRouteCurrentDevice")),
              network === void 0 ? null : React.createElement("span", null, `${network.local.platform} \xB7 ${shortDeviceId(network.local.deviceId)}`)
            ),
            React.createElement(
              "li",
              null,
              React.createElement("small", null, t("connectionRouteVia")),
              React.createElement("strong", null, routeVia),
              React.createElement("span", null, routeViaDetail)
            ),
            React.createElement(
              "li",
              null,
              React.createElement("small", null, t("connectionRouteTo")),
              React.createElement("strong", null, network?.remote.name ?? status.target?.name ?? t("host")),
              React.createElement("span", null, network === void 0 ? t("connectionRouteHost") : `${network.remote.platform} \xB7 ${shortDeviceId(network.remote.deviceId)}`)
            )
          ),
          network === void 0 ? null : React.createElement(
            "section",
            { className: "xcodexRemoteRouteSection" },
            React.createElement("h3", null, t("connectionDetailsConnection")),
            React.createElement(
              "dl",
              null,
              fact(t("connectionId"), detailValue(network.connectionId), !0),
              fact(t("connectedAt"), network.connectedAt === void 0 ? t("notProvided") : formatLocalTime(network.connectedAt)),
              fact(t("preferredTransports"), network.preferredTransports.map((value) => transportLabel(value, t)).join(" \u2192 ")),
              fact(t("controlChannel"), `WebSocket \xB7 ${controlStateLabel}`),
              fact(t("controlAddress"), network.controlChannelUrl, !0)
            )
          ),
          webRtc === void 0 ? null : React.createElement(
            "section",
            { className: "xcodexRemoteRouteSection" },
            React.createElement("h3", null, t("connectionDetailsWebRtc")),
            React.createElement(
              "dl",
              null,
              fact(t("peerState"), `${webRtc.connectionState} \xB7 ICE ${webRtc.iceConnectionState}`),
              fact(t("dataChannel"), detailValue(webRtc.dataChannelState)),
              fact(t("localCandidate"), candidateLabel(webRtc.localCandidateType)),
              fact(t("remoteCandidate"), candidateLabel(webRtc.remoteCandidateType)),
              fact(t("localAddress"), detailValue(webRtc.localAddress), !0),
              fact(t("remoteAddress"), detailValue(webRtc.remoteAddress), !0),
              fact(t("networkProtocol"), detailValue(webRtc.protocol?.toUpperCase())),
              fact(t("relayProtocol"), detailValue(webRtc.relayProtocol?.toUpperCase())),
              fact(t("roundTripTime"), webRtc.currentRoundTripTimeMs === void 0 ? t("notProvided") : `${webRtc.currentRoundTripTimeMs.toLocaleString()} ms`),
              fact(t("availableBitrate"), webRtc.availableOutgoingBitrate === void 0 ? t("notProvided") : formatBitrate(webRtc.availableOutgoingBitrate)),
              fact(t("bytesSent"), webRtc.bytesSent === void 0 ? t("notProvided") : formatByteSize(webRtc.bytesSent)),
              fact(t("bytesReceived"), webRtc.bytesReceived === void 0 ? t("notProvided") : formatByteSize(webRtc.bytesReceived))
            )
          ),
          React.createElement("p", null, t("connectionRouteEncrypted"))
        )))
      );
    }
    return RemoteSessionHeaderAction;
  }
  function hideLocalSessionActions() {
    let selector = 'button,a,[role="button"]', hiddenAttribute = "data-xcodex-remote-hidden-action", localAction = /(?:open|打开).{0,12}vs\s*code|vs\s*code.{0,12}(?:open|打开)|session\s*logs?|download.{0,12}session\s*logs?|会话日志|下载.{0,8}日志/i, inspect = (root) => {
      let candidates = root instanceof Element && root.matches(selector) ? [root, ...Array.from(root.querySelectorAll(selector))] : Array.from(root.querySelectorAll(selector));
      for (let candidate of candidates) {
        if (candidate.closest(".xcodexRemoteSessionHeader") !== null) continue;
        let label = [
          candidate.getAttribute("aria-label"),
          candidate.getAttribute("title"),
          candidate.getAttribute("data-tooltip"),
          candidate.textContent
        ].filter(Boolean).join(" ");
        localAction.test(label) && candidate.setAttribute(hiddenAttribute, "");
      }
    };
    inspect(document.body);
    let observer = new MutationObserver((records) => {
      for (let record4 of records) {
        record4.type === "attributes" && inspect(record4.target);
        for (let node of Array.from(record4.addedNodes))
          node instanceof Element && inspect(node);
      }
    });
    return observer.observe(document.body, {
      subtree: !0,
      childList: !0,
      attributes: !0,
      attributeFilter: ["aria-label", "title", "data-tooltip"]
    }), () => {
      observer.disconnect(), document.querySelectorAll(`[${hiddenAttribute}]`).forEach((element) => element.removeAttribute(hiddenAttribute));
    };
  }

  // packages/plugin/src/client/control-result.ts
  function unwrapControlResult(result, fallbackMessage) {
    if (!result.ok) {
      let remoteCode = result.error?.details?.remoteCode;
      throw Object.assign(new Error(result.error?.message ?? fallbackMessage), {
        code: typeof remoteCode == "string" ? remoteCode : result.error?.code,
        details: result.error?.details
      });
    }
    return result.value;
  }

  // packages/plugin/src/client/navigation.ts
  var pendingWorkspaceSelectionKey = "xcodex-remote:pending-workspace-selection";
  function storedWorkspaceSelection() {
    let raw = window.sessionStorage.getItem(pendingWorkspaceSelectionKey);
    if (raw !== null)
      try {
        let value = JSON.parse(raw);
        if (typeof value.targetDeviceId != "string" || typeof value.workspaceId != "string") throw new Error("invalid");
        if (value.backend !== void 0 && value.backend !== "harness" && value.backend !== "codex" && value.backend !== "cursor" && value.backend !== "antigravity" && value.backend !== "pi" && value.backend !== "claude" && value.backend !== "opencode" && value.backend !== "hermes") throw new Error("invalid");
        if (value.sessionId !== void 0 && typeof value.sessionId != "string") throw new Error("invalid");
        return value;
      } catch {
        window.sessionStorage.removeItem(pendingWorkspaceSelectionKey);
        return;
      }
  }
  function workspacesReady(snapshot) {
    return snapshot.baselinesReady === !0 || snapshot.phase === "ready";
  }

  // packages/plugin/src/client/progress.ts
  function createRemoteProgressView(React) {
    function RemoteProgressView(props) {
      let progress = props.progress;
      if (progress === void 0) return null;
      let percent = Math.max(0, Math.min(100, Math.round(progress.percent))), activeTransports = new Set(progress.activeTransports ?? []), detail = progress.transports !== void 0 && activeTransports.size > 0 ? React.createElement(
        "span",
        { className: "xcodexRemoteProgressRoute" },
        props.t(progress.routeVerb === "using" ? "remoteProgressUsingPrefix" : "remoteProgressTryingPrefix"),
        progress.transports.map((transport, index) => React.createElement(
          React.Fragment,
          { key: `${transport}:${index}` },
          index === 0 ? null : React.createElement("span", { className: "xcodexRemoteProgressRouteArrow", "aria-hidden": !0 }, " -> "),
          React.createElement("span", {
            className: activeTransports.has(transport) ? "isActive" : void 0
          }, transportDiagnosticLabel(transport))
        ))
      ) : props.t(progress.detail);
      return React.createElement(
        "div",
        {
          className: "xcodexRemoteProgress",
          role: "status",
          "aria-live": "polite"
        },
        React.createElement(
          "div",
          { className: "xcodexRemoteProgressHeader" },
          React.createElement("strong", null, props.t(progress.label)),
          React.createElement("span", null, `${percent}%`)
        ),
        React.createElement("p", null, detail),
        React.createElement("div", {
          className: "xcodexRemoteProgressBar",
          role: "progressbar",
          "aria-valuemin": 0,
          "aria-valuemax": 100,
          "aria-valuenow": percent,
          "aria-label": props.t(progress.label)
        }, React.createElement("span", { style: { transform: `scaleX(${percent / 100})` } }))
      );
    }
    return RemoteProgressView;
  }
  async function runConnectHostProgress(preferredTransports, targetDeviceId, control, connectedStep, setProgress, progressRun, action, readyProgress) {
    let runId = progressRun.current + 1;
    progressRun.current = runId;
    let polling = !0, pollTimer, connectedAt, apply = (next) => {
      progressRun.current === runId && setProgress(next);
    }, poll = async () => {
      try {
        let status = await control("status");
        if (!polling || progressRun.current !== runId) return;
        (status.connectionProgress?.phase === "connected" || status.connectedTargetDeviceId === targetDeviceId) && connectedAt === void 0 && (connectedAt = Date.now());
        let next = observedConnectionProgress(status, targetDeviceId, preferredTransports, connectedStep, connectedAt);
        next !== void 0 && apply(next);
      } catch {
      } finally {
        polling && progressRun.current === runId && (pollTimer = window.setTimeout(() => {
          poll();
        }, 300));
      }
    };
    apply({ label: "remoteProgressCheckingHost", detail: "remoteProgressCheckingHostDetail", percent: 12 });
    let pending = action();
    poll();
    try {
      let result = await pending;
      return polling = !1, pollTimer !== void 0 && window.clearTimeout(pollTimer), apply(readyProgress?.(result) ?? { label: "remoteProgressReady", detail: "remoteProgressReadyDetail", percent: 100 }), await new Promise((resolve) => window.setTimeout(resolve, 520)), result;
    } finally {
      polling = !1, pollTimer !== void 0 && window.clearTimeout(pollTimer), progressRun.current === runId && setProgress(void 0);
    }
  }

  // packages/plugin/src/client/pairing.ts
  var import_qrcode = __toESM(require_browser(), 1);
  function createHostPairingPanel(React) {
    return function(props) {
      let { t } = props, [view, setView] = React.useState(void 0), [image, setImage] = React.useState(void 0), [now, setNow] = React.useState(Date.now()), [code, setCode] = React.useState(""), [busy, setBusy] = React.useState(!1), [locked, setLocked] = React.useState(!1), [error, setError] = React.useState(void 0), mounted = React.useRef(!1), flight = React.useRef(!1), attempts = React.useRef(/* @__PURE__ */ new Set()), completed = React.useRef(void 0), completion = React.useRef(props.onComplete);
      completion.current = props.onComplete;
      let apply = (next) => {
        mounted.current && (next && !["created", "claimed", "approved"].includes(next.state) && attempts.current.delete(next.sessionId), setView(next), setLocked(next?.canRetry === !0 || next !== void 0 && attempts.current.has(next.sessionId)), next?.localSaved && completed.current !== next.sessionId && (completed.current = next.sessionId, completion.current()));
      };
      React.useEffect(() => {
        mounted.current = !0;
        let timer, poll = async () => {
          if (!flight.current && !props.disabled && props.serverUrl)
            try {
              apply(await props.control("host.pairing.status"));
            } catch {
            }
          mounted.current && (timer = setTimeout(() => void poll(), 2500));
        };
        return poll(), () => {
          mounted.current = !1, timer && clearTimeout(timer);
        };
      }, [props.serverUrl, props.disabled]), React.useEffect(() => {
        let current = !0;
        return setImage(void 0), view?.qrPayload && import_qrcode.default.toDataURL(view.qrPayload, { width: 184, margin: 1, errorCorrectionLevel: "L" }).then((value) => {
          current && setImage(value);
        }).catch(() => {
          current && setError(t("pairingError"));
        }), () => {
          current = !1;
        };
      }, [view?.qrPayload]);
      let run = async (action, retry2 = !1) => {
        if (!flight.current) {
          flight.current = !0, setBusy(!0), setError(void 0), action === "confirm" && (view && attempts.current.add(view.sessionId), setLocked(!0), setCode(""));
          try {
            apply(await props.control("host.pairing." + action, action === "start" ? {} : {
              sessionId: view?.sessionId,
              ...action === "confirm" && !retry2 ? { verificationCode: code } : {}
            }));
          } catch (reason2) {
            if (mounted.current) {
              let e = reason2;
              setError(t(e.code === "PAIRING_UNSUPPORTED" || e.details?.remoteCode === "PAIRING_UNSUPPORTED" ? "pairingUnsupported" : "pairingError"));
            }
          } finally {
            flight.current = !1, mounted.current && setBusy(!1);
          }
        }
      }, active = view !== void 0 && ["created", "claimed", "approved"].includes(view.state);
      React.useEffect(() => {
        if (!active) return;
        setNow(Date.now());
        let timer = setInterval(() => setNow(Date.now()), 1e3);
        return () => clearInterval(timer);
      }, [active, view?.expiresAt]);
      let remaining = view === void 0 ? 0 : Math.max(0, Math.ceil((new Date(view.expiresAt).getTime() - now) / 1e3)), remainingText = `${Math.floor(remaining / 60).toString().padStart(2, "0")}:${(remaining % 60).toString().padStart(2, "0")}`, retry = locked || view?.canRetry || view?.state === "approved", status = view === void 0 ? "pairingHint" : view.state === "created" ? "pairingScan" : view.state === "claimed" ? "pairingEnter" : view.state === "completed" ? "pairingComplete" : view.state === "approved" ? "pairingPending" : "pairingClosed", instructionLines = t(status).split(`
`), countdown = active ? React.createElement("span", { className: "xcodexRemotePairingCountdown", role: "timer" }, remaining > 0 ? t("pairingExpires", { time: remainingText }) : t("pairingExpired")) : null;
      return React.createElement(
        "section",
        { className: "xcodexRemotePairing", "aria-label": t("pairingTitle") },
        React.createElement(
          "div",
          { className: "xcodexRemotePairingHeading" },
          React.createElement("p", { role: "status", "aria-live": "polite", className: "xcodexRemotePairingInstructions" }, ...instructionLines.flatMap((line, lineIndex) => [React.createElement("span", { key: lineIndex, className: lineIndex === 0 ? "xcodexRemotePairingInstructionPrimary" : "xcodexRemotePairingInstructionSecondary" }, ...line.split("DSH Go").flatMap((part, index) => index === 0 ? [part] : [React.createElement("a", { key: index, href: "https://github.com/ccch1mneyyy/dsh-go", target: "_blank", rel: "noopener noreferrer" }, "DSH Go"), part])), lineIndex < instructionLines.length - 1 ? React.createElement("br", { key: `break-${lineIndex}` }) : null])),
          active && view?.state !== "created" ? countdown : null
        ),
        props.disabled ? React.createElement("p", null, t("pairingSaveServer")) : null,
        image === void 0 ? null : React.createElement("img", { src: image, width: 200, height: 200, alt: t("pairingQr"), className: "xcodexRemotePairingQr" }),
        view?.state !== "created" ? null : React.createElement(
          "div",
          { className: "xcodexRemotePairingQrActions" },
          countdown,
          React.createElement("button", {
            type: "button",
            className: "xcodexRemoteDiscard",
            disabled: busy || props.disabled,
            onClick: () => void run("cancel")
          }, t(busy ? "pairingBusy" : "pairingCancel"))
        ),
        view?.mobile === void 0 ? null : React.createElement("p", { className: "xcodexRemotePairingIdentity" }, React.createElement("strong", null, view.mobile.name), React.createElement("br"), React.createElement("code", null, view.mobile.fingerprint)),
        view?.state !== "claimed" || retry ? null : React.createElement(
          "form",
          { className: "xcodexRemotePairingCodeForm", onSubmit: (event) => {
            event.preventDefault(), event.nativeEvent?.isTrusted && /^[0-9]{8}$/.test(code) && run("confirm");
          } },
          React.createElement("label", null, t("pairingCode"), React.createElement("input", {
            type: "text",
            inputMode: "numeric",
            autoComplete: "off",
            pattern: "[0-9]{8}",
            maxLength: 8,
            value: code,
            disabled: busy,
            onChange: (event) => setCode(event.target.value.replace(/[^0-9]/g, "").slice(0, 8))
          })),
          React.createElement("p", { className: "xcodexRemotePairingCodeWarning" }, t("pairingWarning")),
          React.createElement("div", { className: "xcodexRemotePairingCodeActions" }, React.createElement("button", { type: "submit", className: "xcodexRemoteSave", disabled: busy || props.disabled || !/^[0-9]{8}$/.test(code) }, t("pairingConfirm")), React.createElement("button", { type: "button", className: "xcodexRemoteDiscard", disabled: busy || props.disabled, onClick: () => void run("cancel") }, t("pairingCancel")))
        ),
        error === void 0 ? null : React.createElement("p", { role: "alert", className: "xcodexRemoteError" }, error),
        React.createElement(
          "div",
          { className: "xcodexRemotePairingActions" },
          active && retry ? React.createElement("button", {
            type: "button",
            disabled: busy || props.disabled,
            className: "xcodexRemoteSave",
            onClick: (event) => {
              event.nativeEvent?.isTrusted && run("confirm", !0);
            }
          }, t("pairingRetry")) : null,
          active && retry ? React.createElement("button", { type: "button", className: "xcodexRemoteDiscard", disabled: busy || props.disabled, onClick: () => void run("cancel") }, t("pairingCancel")) : null,
          active || view?.state === "completed" ? null : React.createElement("button", {
            type: "button",
            className: "xcodexRemoteSave",
            disabled: busy || props.disabled || !props.serverUrl,
            onClick: () => void run(active ? "cancel" : "start")
          }, t(busy ? "pairingBusy" : active ? "pairingCancel" : "pairingStart"))
        )
      );
    };
  }

  // packages/plugin/src/client/settings.ts
  var import_qrcode2 = __toESM(require_browser(), 1);
  function createRemotePluginOptions(React) {
    let BrowserLogin = createBrowserLogin(React), ServerNotice = createServerNotice(React), HostPairingPanel = createHostPairingPanel(React), DeviceManagement = createDeviceManagement(React);
    function RemotePluginOptions(props) {
      let { t } = props, subscribeStatus = typeof props.statusFeed?.subscribe == "function" ? props.statusFeed.subscribe : () => () => {
      }, getStatusSnapshot = typeof props.statusFeed?.getSnapshot == "function" ? props.statusFeed.getSnapshot : () => {
      }, modeStatus = React.useSyncExternalStore(
        subscribeStatus,
        getStatusSnapshot,
        getStatusSnapshot
      ), [open, setOpen] = React.useState(props.view === "page"), [serverUrl, setServerUrl] = React.useState(""), [savingServer, setSavingServer] = React.useState(!1), [editingServer, setEditingServer] = React.useState(!1), serverDraftEdited = React.useRef(!1), [remoteToolsBusy, setRemoteToolsBusy] = React.useState(!1), [remoteToolsEnabled, setRemoteToolsEnabled] = React.useState(!0), [associations, setAssociations] = React.useState({}), [loaded, setLoaded] = React.useState(!1), [writable, setWritable] = React.useState(!1), [busy, setBusy] = React.useState(!1), [terminalEnabled, setTerminalEnabled] = React.useState(!1), [debugBusy, setDebugBusy] = React.useState(!1), [debugLogging, setDebugLogging] = React.useState(!1), [resetBusy, setResetBusy] = React.useState(!1), [retryStartupBusy, setRetryStartupBusy] = React.useState(!1), [terminalBusy, setTerminalBusy] = React.useState(!1), [acpBackends, setAcpBackends] = React.useState([]), [acpAvailability, setAcpAvailability] = React.useState({}), [acpChecking, setAcpChecking] = React.useState({}), [acpInstalling, setAcpInstalling] = React.useState({}), [acpCheckResults, setAcpCheckResults] = React.useState({}), [reconnectBusy, setReconnectBusy] = React.useState(!1), [hostStatus, setHostStatus] = React.useState(void 0), [hostName, setHostName] = React.useState(""), [hostDeviceId, setHostDeviceId] = React.useState(""), [clientDeviceId, setClientDeviceId] = React.useState(""), [notice, setNotice] = React.useState(void 0), [error, setError] = React.useState(void 0), [settingsView, setSettingsView] = React.useState(void 0), [signInOpen, setSignInOpen] = React.useState(!1), [loginEmail, setLoginEmail] = React.useState(""), [loginPassword, setLoginPassword] = React.useState(""), [loginMethod, setLoginMethod] = React.useState("password"), [oauthProviders, setOAuthProviders] = React.useState([]), [providersLoading, setProvidersLoading] = React.useState(!1), [providersFailed, setProvidersFailed] = React.useState(!1), [pairingServerUrl, setPairingServerUrl] = React.useState(void 0), [qrSession, setQrSession] = React.useState(void 0), [qrImage, setQrImage] = React.useState(void 0), [qrExpired, setQrExpired] = React.useState(!1), [qrFailed, setQrFailed] = React.useState(!1), [qrBusy, setQrBusy] = React.useState(!1), [qrCompleted, setQrCompleted] = React.useState(!1), [providerReload, setProviderReload] = React.useState(0), [completionReload, setCompletionReload] = React.useState(0), qrFlowRun = React.useRef(0), providerRequestRun = React.useRef(0), loginMethodManuallySelected = React.useRef(!1), associationReadRun = React.useRef(0), association = associations.client ?? associations.host;
      React.useEffect(() => {
        association !== void 0 && setSignInOpen(!1);
      }, [association]);
      let savedServerUrl = settingsView?.config.serverUrl, pairingAvailable = pairingServerUrl !== void 0 && pairingServerUrl === savedServerUrl, serverDirty = savedServerUrl === void 0 || serverUrl.trim() !== savedServerUrl;
      React.useEffect(() => {
        setPairingServerUrl(void 0), setLoginMethod((current) => current === "device_pairing" ? "password" : current);
      }, [savedServerUrl]);
      let applyAssociations = (view) => {
        setAssociations(view.associations ?? (view.association === void 0 ? {} : { host: view.association }));
      }, applyView = (view, updateAssociations = !0) => {
        setSettingsView(view), serverDraftEdited.current || setServerUrl(view.config.serverUrl ?? "https://agent.xcodex.vip"), setTerminalEnabled(view.config.terminal?.enabled ?? !0), setDebugLogging(view.config.logLevel === "debug"), setRemoteToolsEnabled(view.config.remoteTools?.enabled ?? !0), setAcpBackends((view.config.acp?.backends ?? []).map((item) => ({ id: item.id, enabled: item.enabled !== !1 }))), setAcpAvailability(view.acpAvailability ?? {}), updateAssociations && applyAssociations(view), setWritable(view.writable), setLoaded(!0);
      }, load = async () => {
        let run = ++associationReadRun.current, [view, status] = await Promise.all([
          props.control("settings.get"),
          props.control("status").catch(() => {
          })
        ]);
        applyView(view, run === associationReadRun.current), setHostStatus(status?.host), setHostName(status?.deviceName ?? ""), setHostDeviceId(status?.host?.deviceId ?? ""), setClientDeviceId(status?.deviceId ?? "");
      };
      React.useEffect(() => {
        load().catch((reason2) => setError(messageOf(reason2, t)));
      }, []), React.useEffect(() => {
        let active = !0, authorizationKey, unsubscribe = props.statusFeed.subscribe((status) => {
          setHostStatus(status.host), setHostName(status.deviceName ?? ""), setHostDeviceId(status.host?.deviceId ?? ""), setClientDeviceId(status.deviceId ?? "");
          let key = JSON.stringify([
            status.serverUrl,
            status.deviceId,
            status.host?.deviceId,
            status.host?.authorized,
            status.host?.account,
            status.startupError?.code
          ]);
          if (key === authorizationKey) return;
          authorizationKey = key;
          let run = ++associationReadRun.current;
          props.control("settings.get").then((view) => {
            active && run === associationReadRun.current && applyView(view);
          }).catch(() => {
          });
        });
        return () => {
          active = !1, unsubscribe();
        };
      }, [props.statusFeed]), React.useEffect(() => {
        if (!signInOpen || savingServer || serverDirty || providersLoading || !loginMethod.startsWith("oauth:") || !oauthProviders.some((item) => `oauth:${item.id}` === loginMethod) || qrSession !== void 0 || qrExpired || qrFailed || qrCompleted) return;
        let active = !0, run = ++qrFlowRun.current;
        return setQrBusy(!0), setQrFailed(!1), setError(void 0), setQrExpired(!1), props.control("client.account.qr.start", { provider: loginMethod.slice(6) }).then(async (session) => {
          if (!active || run !== qrFlowRun.current) return;
          let image = await import_qrcode2.default.toDataURL(session.scanUrl, {
            width: 184,
            margin: 1,
            errorCorrectionLevel: "L"
          });
          !active || run !== qrFlowRun.current || (setQrSession(session), setQrImage(image));
        }).catch((reason2) => {
          !active || run !== qrFlowRun.current || (setQrFailed(!0), setError(messageOf(reason2, t)));
        }).finally(() => {
          active && run === qrFlowRun.current && setQrBusy(!1);
        }), () => {
          active = !1;
        };
      }, [signInOpen, providersLoading, oauthProviders, loginMethod, qrSession, qrExpired, qrFailed, providerReload, savingServer, serverDirty]), React.useEffect(() => {
        if (!signInOpen || savingServer || serverDirty || !loginMethod.startsWith("oauth:") || qrSession === void 0) return;
        let active = !0, polling = !1, settled = !1, run = qrFlowRun.current, timer, poll = () => {
          polling || settled || !active || run !== qrFlowRun.current || (polling = !0, props.control("client.account.qr.poll", { qrId: qrSession.qrId }).then((result) => {
            !active || settled || run !== qrFlowRun.current || (result.status === "complete" ? (settled = !0, timer !== void 0 && clearInterval(timer), setError(void 0), setQrExpired(!1), setQrCompleted(!0), setQrSession(void 0), setQrImage(void 0), setQrBusy(!1)) : result.status === "expired" && (settled = !0, timer !== void 0 && clearInterval(timer), setQrExpired(!0), setQrSession(void 0), setQrImage(void 0), setQrBusy(!1)));
          }).catch((reason2) => {
            active && !settled && run === qrFlowRun.current && setError(messageOf(reason2, t));
          }).finally(() => {
            polling = !1;
          }));
        };
        return poll(), timer = setInterval(poll, 1500), () => {
          active = !1, settled = !0, timer !== void 0 && clearInterval(timer);
        };
      }, [signInOpen, loginMethod, qrSession, savingServer, serverDirty]), React.useEffect(() => {
        if (!signInOpen || savingServer || serverDirty || !qrCompleted) return;
        let active = !0;
        return setError(void 0), props.control("settings.get").then((view) => {
          active && (applyView(view), setSignInOpen(!1), setQrCompleted(!1), setLoginPassword(""), setNotice({ key: "authorizationComplete" }));
        }).catch((reason2) => {
          active && setError(messageOf(reason2, t));
        }), () => {
          active = !1;
        };
      }, [signInOpen, qrCompleted, completionReload, savingServer, serverDirty]);
      let saveLoginServer = async (serverUrlOverride) => {
        let nextServerUrl = (serverUrlOverride ?? serverUrl).trim();
        if (!(busy || savingServer || !writable || nextServerUrl === "" || serverUrlOverride === void 0 && !serverDirty)) {
          setSavingServer(!0), setBusy(!0), setError(void 0), setNotice(void 0), qrFlowRun.current += 1, providerRequestRun.current += 1, setQrSession(void 0), setQrImage(void 0), setQrCompleted(!1), setQrFailed(!1), setQrExpired(!1), setQrBusy(!1);
          try {
            let view = await props.control("settings.server.set", { serverUrl: nextServerUrl });
            serverDraftEdited.current = !1, setEditingServer(!1), applyView(view), setLoginPassword(""), setLoginEmail(""), setHostStatus(void 0), setProviderReload((value) => value + 1), setNotice({ key: view.applies === "live" ? "serverSavedLive" : "serverSaved" });
          } catch (reason2) {
            setError(messageOf(reason2, t));
          } finally {
            setSavingServer(!1), setBusy(!1);
          }
        }
      }, signInClient = async () => {
        if (!(savingServer || serverDirty || loginEmail.trim() === "" || loginPassword === "")) {
          setBusy(!0), setError(void 0);
          try {
            let result = await props.control("settings.configure", {
              role: "client",
              serverUrl: serverUrl.trim() || "https://agent.xcodex.vip",
              email: loginEmail.trim(),
              password: loginPassword
            });
            applyView(result.settings), setSignInOpen(!1), setLoginPassword(""), setNotice({ key: "authorizationComplete" });
          } catch (reason2) {
            setError(messageOf(reason2, t));
          } finally {
            setBusy(!1);
          }
        }
      }, selectLoginMethod = (method) => {
        loginMethodManuallySelected.current = !0, method !== loginMethod && (qrFlowRun.current += 1, setLoginMethod(method), setQrSession(void 0), setQrImage(void 0), setQrExpired(!1), setQrFailed(!1), setQrBusy(!1), setQrCompleted(!1), setError(void 0));
      }, logout = async () => {
        let run = ++associationReadRun.current;
        setBusy(!0), setError(void 0), setNotice(void 0);
        try {
          let view = await props.control("settings.logout");
          applyView(view, run === associationReadRun.current), setSignInOpen(!1), setNotice({ key: "signedOut" });
        } catch (reason2) {
          setError(messageOf(reason2, t));
        } finally {
          setBusy(!1);
        }
      }, reconnectHost = async () => {
        setReconnectBusy(!0), setError(void 0), setNotice(void 0);
        try {
          let status = await props.control("host.reconnect");
          setHostStatus(status.host), setNotice({ key: "reconnectStarted" });
        } catch (reason2) {
          setError(messageOf(reason2, t));
        } finally {
          setReconnectBusy(!1);
        }
      }, setCurrentDeviceControl = async (enabled) => {
        setBusy(!0), setError(void 0), setNotice(void 0);
        try {
          let status = await props.control("host.authorization.set", { enabled });
          setHostStatus(status.host);
        } catch (reason2) {
          setError(messageOf(reason2, t));
        } finally {
          setBusy(!1);
        }
      }, setTerminalRemote = async (enabled) => {
        let previous = terminalEnabled;
        setTerminalEnabled(enabled), setTerminalBusy(!0), setError(void 0), setNotice(void 0);
        try {
          let view = await props.control("settings.development.set", { terminalEnabled: enabled });
          applyView(view), setNotice({ key: "terminalSaved" });
        } catch (reason2) {
          setTerminalEnabled(previous), setError(messageOf(reason2, t));
        } finally {
          setTerminalBusy(!1);
        }
      }, setRemoteTools = async (enabled) => {
        setRemoteToolsBusy(!0), setError(void 0), setNotice(void 0);
        try {
          let view = await props.control("settings.development.set", { remoteToolsEnabled: enabled, terminalEnabled });
          applyView(view), setNotice({ key: "remoteToolsSaved" });
        } catch (reason2) {
          setRemoteToolsEnabled(!enabled), setError(messageOf(reason2, t));
        } finally {
          setRemoteToolsBusy(!1);
        }
      }, checkAcp = async (backend) => {
        if (!acpChecking[backend]) {
          setAcpChecking((current) => ({ ...current, [backend]: !0 })), setAcpCheckResults((current) => ({ ...current, [backend]: void 0 })), setError(void 0);
          try {
            let view = await props.control("settings.get");
            applyView(view);
            let available = view.acpAvailability?.[backend] === !0;
            !available && view.writable && view.config.acp?.backends?.some((item) => item.id === backend && item.enabled !== !1) && applyView(await props.control("settings.acp.set", { backend, enabled: !1 })), setAcpCheckResults((current) => ({ ...current, [backend]: available })), setNotice({ key: available ? "acpAvailable" : "acpUnavailable" }), setTimeout(() => setAcpCheckResults((current) => ({ ...current, [backend]: void 0 })), 5e3);
          } catch (reason2) {
            setError(messageOf(reason2, t));
          } finally {
            setAcpChecking((current) => ({ ...current, [backend]: !1 }));
          }
        }
      }, removeAcp = async (backend) => {
        setBusy(!0), setError(void 0);
        try {
          let view = await props.control("settings.acp.remove", { id: backend });
          applyView(view);
        } catch (reason2) {
          setError(messageOf(reason2, t));
        } finally {
          setBusy(!1);
        }
      }, installOrConfigureAcp = async (backend) => {
        if (!acpInstalling[backend]) {
          setAcpInstalling((current) => ({ ...current, [backend]: !0 })), setError(void 0);
          try {
            let view = await props.control("settings.acp.installOrConfigure", { backend });
            applyView(view), view.acpInstallResult?.action === "download_required" && view.acpInstallResult.downloadUrl ? setNotice({
              key: "acpDownloadRequired",
              params: { backend: backend === "cursor" ? "Cursor" : backend === "antigravity" ? "Antigravity" : backend === "hermes" ? "Hermes" : backend, url: view.acpInstallResult.downloadUrl }
            }) : view.acpInstallResult?.action === "installed" ? setNotice({ key: "acpInstalledNotice" }) : setNotice({ key: "acpConfiguredNotice" });
          } catch (reason2) {
            setError(messageOf(reason2, t));
          } finally {
            setAcpInstalling((current) => ({ ...current, [backend]: !1 }));
          }
        }
      }, setDebug = async (enabled) => {
        if (!debugBusy) {
          setDebugBusy(!0), setError(void 0);
          try {
            applyView(await props.control("settings.development.set", { debugLogging: enabled }));
          } catch (reason2) {
            setError(messageOf(reason2, t));
          } finally {
            setDebugBusy(!1);
          }
        }
      }, developmentSetting = React.createElement(
        "section",
        { className: "xcodexRemoteDevelopmentSettings" },
        React.createElement(
          "div",
          { className: "xcodexRemoteAuthorizationSetting" },
          React.createElement(
            "div",
            null,
            React.createElement("strong", null, t("debugLogging")),
            React.createElement("p", null, t("debugLoggingHint"))
          ),
          React.createElement("input", {
            type: "checkbox",
            role: "switch",
            checked: debugLogging,
            disabled: busy || debugBusy || !writable,
            "aria-label": t("debugLogging"),
            onChange: (event) => void setDebug(event.target.checked)
          })
        ),
        React.createElement(
          "div",
          { className: "xcodexRemoteAuthorizationSetting" },
          React.createElement(
            "div",
            null,
            React.createElement("strong", null, t("terminalRemote")),
            React.createElement("p", null, t("terminalRemoteHint"))
          ),
          React.createElement("input", {
            type: "checkbox",
            role: "switch",
            checked: terminalEnabled,
            disabled: busy || terminalBusy || !writable,
            "aria-label": t("terminalRemote"),
            onChange: (event) => void setTerminalRemote(event.target.checked)
          })
        ),
        React.createElement(
          "div",
          { className: "xcodexRemoteAuthorizationSetting" },
          React.createElement(
            "div",
            null,
            React.createElement("strong", null, t("remoteTools")),
            React.createElement("p", null, t("remoteToolsHint"))
          ),
          React.createElement("input", {
            type: "checkbox",
            role: "switch",
            checked: remoteToolsEnabled,
            disabled: remoteToolsBusy || !writable,
            "aria-label": t("remoteTools"),
            onChange: (event) => {
              let enabled = event.target.checked;
              setRemoteToolsEnabled(enabled), setRemoteTools(enabled);
            }
          })
        )
      ), resetIdentity = async () => {
        if (!window.confirm(t("resetIdentityConfirm"))) return;
        let run = ++associationReadRun.current;
        setResetBusy(!0), setError(void 0), setNotice(void 0);
        try {
          let view = await props.control("settings.identity.reset", {}), status = await props.control("status").catch(() => {
          });
          applyView(view, run === associationReadRun.current), status !== void 0 && (setHostStatus(status.host), setHostName(status.deviceName ?? ""), setHostDeviceId(status.host?.deviceId ?? ""), setClientDeviceId(status.deviceId ?? "")), setSignInOpen(!1), setNotice({ key: "resetIdentitySuccess" });
        } catch (reason2) {
          setError(messageOf(reason2, t));
        } finally {
          setResetBusy(!1);
        }
      }, resetDisabledByStartupState = settingsView?.startupError?.code === "STORAGE_CONFLICT" || settingsView?.startupError?.code === "IDENTITY_LOCKED", retryStartup = async () => {
        if (retryStartupBusy) return;
        let run = ++associationReadRun.current;
        setRetryStartupBusy(!0), setError(void 0), setNotice(void 0);
        try {
          let view = await props.control("settings.startup.retry", {}), status = await props.control("status").catch(() => {
          });
          applyView(view, run === associationReadRun.current), setHostStatus(status?.host), setHostName(status?.deviceName ?? ""), setHostDeviceId(status?.host?.deviceId ?? ""), setClientDeviceId(status?.deviceId ?? ""), setNotice({ key: "retryStartupSuccess" });
        } catch (reason2) {
          setError(messageOf(reason2, t)), load().catch(() => {
          });
        } finally {
          setRetryStartupBusy(!1);
        }
      }, resetIdentitySetting = React.createElement(
        "div",
        { className: "xcodexRemoteAuthorizationSetting" },
        React.createElement(
          "div",
          null,
          React.createElement("strong", null, t("resetIdentity")),
          React.createElement("p", null, t("resetIdentityHint"))
        ),
        React.createElement("button", {
          type: "button",
          className: "xcodexRemoteDiscard",
          disabled: busy || resetBusy || !writable || resetDisabledByStartupState,
          onClick: () => void resetIdentity()
        }, t(resetBusy ? "resettingAction" : "resetIdentity"))
      ), startupErrorBanner = settingsView?.startupError !== void 0 ? React.createElement(
        "div",
        { className: "xcodexRemoteError", role: "alert" },
        React.createElement("p", null, startupErrorMessage(settingsView.startupError, t)),
        React.createElement("button", {
          type: "button",
          className: "xcodexRemoteDiscard",
          disabled: busy || resetBusy || retryStartupBusy,
          onClick: () => void retryStartup()
        }, t("retryStartup"))
      ) : null, acpSetting = React.createElement(
        "details",
        { className: "xcodexRemoteAuthorizationSetting xcodexRemoteAcpSetting" },
        React.createElement(
          "summary",
          null,
          React.createElement(
            "div",
            { className: "xcodexRemoteAcpSummaryText" },
            React.createElement("strong", null, t("agentBackends")),
            React.createElement("p", null, t("acpHint"), React.createElement("a", {
              href: "https://github.com/liguobao/ds-harness-remote/blob/feat/cursor-remote/docs/acp-remote.md",
              target: "_blank",
              rel: "noopener noreferrer",
              onClick: (event) => event.stopPropagation()
            }, t("acpDocumentation")))
          )
        ),
        React.createElement(
          "div",
          { className: "xcodexRemoteAcpList" },
          acpBackends.map((item) => React.createElement(
            "div",
            { key: item.id, className: "xcodexRemoteAuthorizationSetting" },
            React.createElement("div", null, React.createElement("strong", null, item.id === "codex" ? "CodeX" : item.id === "cursor" ? "Cursor" : item.id === "antigravity" ? "AGY" : item.id === "claude" ? "Claude" : item.id === "pi" ? "Pi" : item.id === "opencode" ? "OpenCode" : item.id === "hermes" ? "Hermes" : item.id), null),
            React.createElement(
              "span",
              { className: "xcodexRemoteAcpCheckCell" },
              // One entry per backend: while the command is unresolved this slot is
              // the fix (scan / install), once it resolves it turns back into the
              // read-only availability check. Keeping both visible at once made the
              // row read as two competing actions.
              writable && !busy && acpAvailability[item.id] !== !0 && ["codex", "cursor", "antigravity", "pi", "claude", "opencode", "hermes"].includes(item.id) ? React.createElement("a", {
                href: `#install-acp-${item.id}`,
                className: `xcodexRemoteAcpInstallLink${acpInstalling[item.id] ? " isInstalling" : ""}`,
                onClick: (event) => {
                  event.preventDefault(), installOrConfigureAcp(item.id);
                }
              }, acpInstalling[item.id] ? t("installingAcp") : ["cursor", "antigravity", "hermes"].includes(item.id) ? t("configureAcp") : t("installAcp")) : React.createElement(
                "a",
                { href: `#check-acp-${item.id}`, className: `xcodexRemoteAcpCheckLink${acpChecking[item.id] ? " isChecking" : acpCheckResults[item.id] === void 0 ? "" : acpCheckResults[item.id] ? " isPassed" : " isFailed"}`, onClick: (event) => {
                  event.preventDefault(), checkAcp(item.id);
                } },
                acpChecking[item.id] ? t("checkingAcp") : acpCheckResults[item.id] === void 0 ? t("checkAcp") : t(acpCheckResults[item.id] ? "acpCheckPassed" : "acpCheckFailed")
              )
            ),
            ["codex", "cursor", "antigravity", "pi", "claude", "opencode", "hermes"].includes(item.id) ? null : React.createElement("a", { href: `#remove-acp-${item.id}`, className: "xcodexRemoteAcpRemoveLink", onClick: (event) => {
              event.preventDefault(), removeAcp(item.id);
            } }, t("removeAcp")),
            React.createElement("input", {
              type: "checkbox",
              role: "switch",
              checked: settingsView?.config.acp?.enabled === !0 && item.enabled && acpAvailability[item.id] === !0,
              "aria-label": item.id,
              disabled: busy || !writable || acpChecking[item.id] === !0 || acpAvailability[item.id] !== !0,
              onChange: (event) => void props.control("settings.acp.set", { backend: item.id, enabled: event.target.checked }).then((view) => {
                applyView(view), setAcpBackends((view.config.acp?.backends ?? []).map((v) => ({ id: v.id, enabled: v.enabled !== !1 })));
              }).catch((reason2) => setError(messageOf(reason2, t)))
            })
          ))
        )
      );
      if (props.view === "summary") return React.createElement("span", null, t("pluginDescription"));
      let deviceManagementSection = React.createElement(DeviceManagement, {
        control: props.control,
        t,
        busy,
        localDeviceIds: [hostStatus?.deviceId, clientDeviceId].filter((id) => !!id)
      });
      if (settingsView?.config.managedAgents?.enabled === !0) return React.createElement(
        "div",
        {
          className: "xcodexRemotePluginCard xcodexRemotePluginModern xagentAccountPanel",
          "data-xcodex-remote-settings": ""
        },
        startupErrorBanner,
        React.createElement(
          "div",
          { className: "xaAccountLine" },
          React.createElement("span", null, t("accountLabel")),
          association === void 0 ? React.createElement(BrowserLogin, { control: props.control, t, serverUrl, hostOnly: hostStatus?.pairingHostOnly === !0, disabled: busy, onComplete: load }) : React.createElement(
            React.Fragment,
            null,
            React.createElement("strong", null, association.account === void 0 ? t("authorizationComplete") : displayRemoteAccount(association.account)),
            React.createElement("button", { type: "button", disabled: busy, onClick: () => void logout() }, t(busy ? "signingOut" : "signOut"))
          )
        ),
        React.createElement(
          "dl",
          { className: "xagentAccountFacts" },
          React.createElement("div", null, React.createElement("dt", null, t("hostName")), React.createElement("dd", null, hostName || "\u2014")),
          association && React.createElement("div", null, React.createElement("dt", null, t("connection")), React.createElement("dd", null, connectionStatusLabel(hostStatus, t))),
          React.createElement("div", null, React.createElement("dt", null, t("serverUrl")), React.createElement("dd", null, serverUrl))
        ),
        association && props.legacyPicker?.(),
        association !== void 0 ? deviceManagementSection : null,
        React.createElement(
          "nav",
          { className: "xaResources" },
          ...[["installGuide", "#readme"], ["releaseHistory", "/releases"], ["projectLicense", "/blob/main/LICENSE"]].map(([label, path]) => React.createElement("a", { key: label, href: "https://github.com/XAgent-Xcoder/Xagent" + path, target: "_blank", rel: "noopener noreferrer" }, t(label), " \u2197"))
        ),
        error === void 0 ? null : React.createElement("p", { role: "alert" }, error)
      );
      let orderedQrProviders = [...oauthProviders].sort((a, b) => +(b.id === props.preferredQrProvider) - +(a.id === props.preferredQrProvider)), selectedProvider = oauthProviders.find((item) => `oauth:${item.id}` === loginMethod), scanLabel = t("scanWithProvider", { provider: selectedProvider?.displayName ?? "" }), passwordVisible = !savingServer && !serverDirty && loginMethod === "password" && (loginMethodManuallySelected.current || !providersLoading && oauthProviders.length === 0), qrLoginTab = (provider) => React.createElement("button", {
        key: provider.id,
        type: "button",
        role: "tab",
        id: `xcodex-remote-settings-oauth:${provider.id}-tab`,
        "aria-selected": loginMethod === `oauth:${provider.id}`,
        "aria-controls": `xcodex-remote-settings-oauth:${provider.id}-panel`,
        className: loginMethod === `oauth:${provider.id}` ? "isActive" : "",
        disabled: busy,
        onClick: () => selectLoginMethod(`oauth:${provider.id}`)
      }, provider.displayName), inlineSignIn = !signInOpen || association !== void 0 ? null : React.createElement(
        "div",
        {
          id: "xcodex-remote-inline-signin",
          className: "xcodexRemoteInlineSignIn"
        },
        React.createElement(BrowserLogin, { control: props.control, t, serverUrl, disabled: serverDirty || savingServer, onComplete: async () => {
          await load(), setSignInOpen(!1);
        } }),
        React.createElement(
          "div",
          { className: "xcodexRemoteServiceAddress" },
          React.createElement("span", null, t("currentServiceAddress")),
          editingServer ? React.createElement(
            "form",
            {
              className: "xcodexRemoteLoginServer",
              onSubmit: (event) => {
                event.preventDefault(), saveLoginServer();
              }
            },
            React.createElement("input", {
              id: "xcodex-remote-settings-server",
              type: "url",
              required: !0,
              "aria-label": t("serverUrl"),
              value: serverUrl,
              disabled: busy || savingServer || !writable,
              autoComplete: "url",
              placeholder: t("serverUrl"),
              onChange: (event) => {
                serverDraftEdited.current = !0, setServerUrl(event.target.value);
              }
            }),
            React.createElement("button", {
              type: "submit",
              disabled: busy || savingServer || !writable || !serverDirty || serverUrl.trim() === ""
            }, t(savingServer ? "saving" : "save")),
            React.createElement("button", {
              type: "button",
              disabled: busy || savingServer || !writable,
              onClick: () => {
                serverDraftEdited.current = !0, setServerUrl("https://agent.xcodex.vip"), saveLoginServer("https://agent.xcodex.vip");
              }
            }, t("restoreDefaultServiceAddress")),
            React.createElement("button", {
              type: "button",
              disabled: busy || savingServer || !writable,
              onClick: () => {
                serverDraftEdited.current = !1, setServerUrl(savedServerUrl ?? "https://agent.xcodex.vip"), setEditingServer(!1);
              }
            }, t("cancelServiceAddressEdit"))
          ) : React.createElement(
            React.Fragment,
            null,
            React.createElement("a", {
              href: savedServerUrl ?? serverUrl,
              target: "_blank",
              rel: "noreferrer"
            }, savedServerUrl ?? serverUrl),
            React.createElement("button", {
              type: "button",
              className: "xcodexRemoteServiceAddressEdit",
              disabled: busy || savingServer || !writable,
              title: t("editServiceAddress"),
              "aria-label": t("editServiceAddress"),
              onClick: () => setEditingServer(!0)
            }, React.createElement("svg", {
              viewBox: "0 0 24 24",
              width: 16,
              height: 16,
              fill: "none",
              stroke: "currentColor",
              strokeWidth: 1.8,
              strokeLinecap: "round",
              strokeLinejoin: "round",
              "aria-hidden": !0
            }, React.createElement("path", { d: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4L16.5 3.5Z" })))
          )
        )
      );
      return React.createElement(
        props.view === "page" ? "div" : "li",
        {
          className: `xcodexRemotePluginCard${open ? " isOpen" : ""}${props.view === "page" ? " xcodexRemotePluginModern" : ""}`,
          ...props.view === "page" ? { "data-xcodex-remote-settings": "" } : {}
        },
        React.createElement(
          "div",
          { className: "xcodexRemotePluginCardHeader" },
          React.createElement(
            "button",
            {
              type: "button",
              className: "xcodexRemotePluginCardToggle",
              "aria-expanded": open,
              "aria-label": t(open ? "collapseSettings" : "expandSettings", { name: t("pluginTitle") }),
              onClick: () => setOpen((current) => !current)
            },
            React.createElement(
              "span",
              { className: "xcodexRemotePluginCardHeading" },
              React.createElement("strong", null, t("pluginTitle")),
              React.createElement("span", null, t("pluginDescription"))
            ),
            association === void 0 ? null : React.createElement("span", {
              className: `xcodexRemotePluginCardStatus${connectionStatusClass(hostStatus)}`
            }, hostStatus?.authorized && !hostStatus.accountRequired && !hostStatus.online && (hostStatus.error !== void 0 || hostStatus.lastActiveAt !== void 0) ? React.createElement(ServerNotice, {
              offline: !0,
              linked: (hostStatus.connectedClients?.length ?? 0) > 0,
              expiresAt: hostStatus.recoveryExpiresAt,
              t
            }) : modeStatus?.mode === "remote" ? t("remoteTarget", { name: modeStatus.target?.name ?? t("host") }) : t("local")),
            React.createElement("span", { className: "xcodexRemotePluginCardChevron", "aria-hidden": !0 }, "\u2304")
          )
        ),
        open ? React.createElement(
          "div",
          { className: "xcodexRemotePluginCardBody" },
          loaded ? association !== void 0 ? React.createElement(
            "div",
            { className: "xcodexRemoteSettings" },
            React.createElement(
              "div",
              { className: "xcodexRemoteAssociation" },
              React.createElement("span", null, t(association.account === void 0 ? "authorization" : "account")),
              React.createElement("strong", null, association.account === void 0 ? t("authorizationComplete") : displayRemoteAccount(association.account)),
              React.createElement("p", null, association.account === void 0 ? serverUrl : t("authorizedOn", { role: "Remote", serverUrl }))
            ),
            deviceManagementSection,
            React.createElement(
              "div",
              { className: "xcodexRemoteHostIdentity" },
              React.createElement(
                "div",
                null,
                React.createElement("span", null, t("hostName")),
                React.createElement("strong", null, hostName || "\u2014")
              ),
              React.createElement(
                "div",
                null,
                React.createElement("span", null, t("deviceId")),
                React.createElement("code", null, hostDeviceId || "\u2014")
              )
            ),
            startupErrorBanner,
            developmentSetting,
            props.legacyPicker?.(),
            resetIdentitySetting,
            acpSetting,
            React.createElement(
              "div",
              { className: "xcodexRemoteAuthorizationSetting" },
              React.createElement(
                "div",
                null,
                React.createElement("strong", null, t("allowControlCurrentDevice")),
                React.createElement("p", null, t("thisMachineHost"))
              ),
              React.createElement("input", {
                type: "checkbox",
                role: "switch",
                disabled: busy,
                "aria-label": t("allowControlCurrentDevice"),
                checked: hostStatus?.authorized === !0,
                onChange: (event) => void setCurrentDeviceControl(event.target.checked)
              })
            ),
            React.createElement(
              "div",
              { className: "xcodexRemoteConnection", "aria-live": "polite" },
              React.createElement(
                "div",
                { className: "xcodexRemoteConnectionSummary" },
                React.createElement("span", null, t("connection")),
                React.createElement(
                  "strong",
                  null,
                  React.createElement("span", {
                    className: `xcodexRemoteConnectionDot${connectionStatusClass(hostStatus)}`,
                    "aria-hidden": !0
                  }),
                  connectionStatusLabel(hostStatus, t)
                ),
                React.createElement("p", null, hostStatus === void 0 ? t("checkingConnection") : hostStatus.lastActiveAt === void 0 ? t("neverConnected") : t("lastActive", { time: formatLocalTime(hostStatus.lastActiveAt) }))
              ),
              React.createElement("button", {
                type: "button",
                className: "xcodexRemoteReconnect",
                disabled: reconnectBusy || hostStatus?.configured === !1,
                onClick: () => void reconnectHost()
              }, t(reconnectBusy ? "reconnectingAction" : "reconnect"))
            ),
            hostStatus?.authorized && !hostStatus.accountRequired ? React.createElement(ServerNotice, {
              offline: !hostStatus.online && hostStatus.reconnecting,
              linked: (hostStatus.connectedClients?.length ?? 0) > 0,
              expiresAt: hostStatus.recoveryExpiresAt,
              t
            }) : null,
            hostStatus?.error === void 0 || hostStatus.online || hostStatus.reconnecting && hostStatus.error === "CONNECTION_FAILED" ? null : React.createElement("p", { className: "xcodexRemoteConnectionIssue", role: "status" }, connectionErrorMessage(hostStatus.error, t)),
            writable ? null : React.createElement("p", { className: "xcodexRemoteError" }, t("readOnly")),
            React.createElement(
              "div",
              { className: "xcodexRemoteSettingsFooter" },
              React.createElement("p", {
                className: error !== void 0 ? "xcodexRemoteError" : "xcodexRemoteNotice",
                role: error !== void 0 ? "alert" : "status"
              }, error ?? (notice === void 0 ? "" : t(notice.key, notice.params))),
              React.createElement("button", {
                type: "button",
                className: "xcodexRemoteDiscard",
                disabled: busy || !writable,
                onClick: () => void logout()
              }, t(busy ? "signingOut" : "signOut"))
            ),
            inlineSignIn
          ) : React.createElement(
            "div",
            { className: "xcodexRemoteSettings" },
            startupErrorBanner,
            React.createElement(
              "div",
              { className: "xcodexRemoteHostIdentity" },
              React.createElement(
                "div",
                null,
                React.createElement("span", null, t("hostName")),
                React.createElement("strong", null, hostName || "\u2014")
              ),
              React.createElement(
                "div",
                null,
                React.createElement("span", null, t("deviceId")),
                React.createElement("code", null, hostDeviceId || "\u2014")
              )
            ),
            developmentSetting,
            props.legacyPicker?.(),
            resetIdentitySetting,
            acpSetting,
            React.createElement(
              "div",
              { className: "xcodexRemoteSettingsSignIn" },
              React.createElement("p", { className: "xcodexRemoteSettingsState" }, t("authorizeFromRemote")),
              React.createElement("button", {
                type: "button",
                className: signInOpen ? "xcodexRemoteDiscard" : "xcodexRemoteSave",
                disabled: busy || resetBusy || !loaded || settingsView?.startupError !== void 0,
                "aria-expanded": signInOpen,
                "aria-controls": "xcodex-remote-inline-signin",
                onClick: () => {
                  setError(void 0), setSignInOpen((current) => !current);
                }
              }, t(signInOpen ? "close" : "signInAccount"))
            ),
            inlineSignIn,
            writable ? null : React.createElement("p", { className: "xcodexRemoteError" }, t("readOnly")),
            error !== void 0 || notice !== void 0 ? React.createElement(
              "div",
              { className: "xcodexRemoteSettingsFooter" },
              React.createElement("p", {
                className: error !== void 0 ? "xcodexRemoteError" : "xcodexRemoteNotice",
                role: error !== void 0 ? "alert" : "status"
              }, error ?? t(notice.key, notice.params))
            ) : null
          ) : React.createElement("p", { className: "xcodexRemoteSettingsState" }, error ?? t("loadingSettings"))
        ) : null
      );
    }
    return RemotePluginOptions;
  }

  // packages/plugin/src/client/panel-style.ts
  var panelStyle = `
.xaPanel{height:100%;min-height:0;overflow:auto;box-sizing:border-box;background:var(--dsw-alias-bg-layer-1,Canvas);color:var(--dsw-alias-label-primary,CanvasText);font:inherit;container-type:inline-size;--xa-edge:var(--dsw-alias-border-l2,ButtonBorder);--xa-surface:var(--dsw-alias-bg-layer-2,Canvas);--xa-muted:var(--dsw-alias-label-secondary,CanvasText);--xa-accent:var(--dsw-alias-brand-primary,Highlight)}
.xaContent{box-sizing:border-box;max-width:1060px;margin:0 auto;padding:clamp(20px,4cqw,52px);display:grid;align-content:start;gap:16px;min-height:100%}
.xaPanel h1,.xaPanel h2,.xaPanel h3,.xaPanel p{margin:0}.xaPanel h1{font-size:27px;letter-spacing:-.035em;margin-bottom:8px}.xaPanel h2{font-size:18px}.xaPanel h3{font-size:14px}.xaPanel small,.xaPanel p{color:var(--xa-muted)}.xaPanel small{font-size:12px}.xaCard,.xaComposer{min-width:0;border:1px solid var(--xa-edge);border-radius:12px;background:var(--xa-surface);padding:20px}.xaCard{display:grid;align-content:start;gap:16px}
.xaRow,.xaClient,.xaSwitch,.xaPanel form{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.xaRow>button:last-child,.xaSwitch{margin-inline-start:auto}.xaPanel button,.xaPanel select,.xaPanel input,.xaPanel textarea{font:inherit;color:inherit}.xaPanel button,.xaPanel select{border:1px solid var(--xa-edge);border-radius:7px;background:var(--xa-surface);padding:7px 11px;cursor:pointer}.xaPanel button:hover:enabled{background:var(--dsw-alias-interactive-bg-hover)}.xaPanel button:disabled{opacity:.5;cursor:default}.xaPanel :focus-visible{outline:2px solid var(--xa-accent);outline-offset:2px}.xaPanel .xaBack,.xaPanel .xaLink{justify-self:start;background:transparent;border:0;padding-inline:0}.xaPanel .xaLink{color:var(--xa-accent)}.xaPanel .xaBack{color:var(--xa-muted)}
.xaPhoneList{list-style:none;margin:0;padding:0;border:1px solid var(--xa-edge);border-radius:10px;overflow:hidden}.xaPhoneList li{padding:10px 14px;border-top:1px solid var(--xa-edge);background:var(--dsw-alias-bg-layer-1)}.xaPhoneList li:first-child{border-top:0}.xaCheck{display:flex;align-items:center;gap:10px}.xaCheck input{appearance:auto;width:16px;height:16px;flex:0 0 auto;margin:0}
.xaPhoneListHead{display:flex;align-items:center;justify-content:space-between;gap:12px}.xaPhoneListHead p{margin:0}.xaSmallButton{font-size:12px}
.xaSwitch input{appearance:none;width:34px;height:20px;position:relative;background:var(--xa-edge);border:0;border-radius:12px;cursor:pointer}.xaSwitch input:checked{background:var(--xa-accent)}.xaSwitch input:before{content:'';position:absolute;inset:3px auto 3px 3px;width:14px;border-radius:50%;background:var(--dsw-alias-label-primary,CanvasText)}.xaSwitch input:checked:before{background:var(--dsw-alias-label-primary-inverted,Canvas);transform:translateX(14px)}.xaState{display:flex;align-items:center;gap:6px;margin-top:3px}.xaState:before{content:'';width:7px;height:7px;border-radius:50%;background:var(--dsw-alias-label-tertiary,GrayText)}.xaState[data-online=true]:before{background:var(--dsw-alias-state-success-primary,currentColor)}
.xaContent { grid-template-columns:minmax(0,1fr); }
.xaWelcome { display:grid; grid-template-rows:auto 1fr auto; min-height:calc(100% - 4px); gap:40px; align-self:stretch; }
.xaContent:has(>.xaWelcome) { grid-template-rows:1fr; align-content:stretch; }
.xaWelcome .xcodexRemoteBrowserLogin { justify-self:center; align-self:center; justify-items:center; text-align:center; padding:32px 0; }
.xaWelcome svg { margin-bottom:20px; max-width:100%; }
.xaWelcome h1 { margin:0; }
.xaWelcome button.xaPrimary { margin-top:14px; padding:10px 20px; width:auto; }
.xaBrand { display:flex; align-items:center; gap:12px; font-size:22px; letter-spacing:-.03em; font-weight:600; }
.xaBrand img { border-radius:20%; }
.xaHome { line-height:1.55; overflow-wrap:anywhere; font-size:14px; }
.xaHome>nav { display:flex; gap:26px; border-bottom:1px solid var(--xa-edge); margin:18px 0 24px; }
.xaHome>nav button { border:0; border-radius:0; background:none; padding:12px 0; color:var(--xa-muted); }
.xaHome>nav button[aria-pressed=true] { color:inherit; box-shadow:inset 0 -2px currentColor; font-weight:600; }
.xaHome>section[hidden] { display:none; }
.xaHome h3 { margin:22px 0 12px; font-size:15px; }
.xaHome .xaMachine { padding:8px 0 22px; margin-bottom:18px; border-bottom:1px solid var(--xa-edge); }
.xaHome .xaClient { padding:8px 0; }
.xaHome .xaClient small { margin-inline-start:auto; }
.xaHome footer { display:flex; flex-wrap:wrap; gap:14px; align-items:baseline; justify-content:space-between; padding:18px 0; }
.xaGuide { flex:1; }
.xaGuide summary { cursor:pointer; }
.xaGuide p { margin-top:10px; }
.xaPreferences p { margin:10px 0 18px; font-size:13px; }
.xaPreferences .xaCheck { border-bottom:1px solid var(--xa-edge); padding:13px 0; cursor:pointer; }
.xaPreferences .xaCheck input:last-child { margin-inline-start:auto; }
.xaPreferences footer { justify-content:flex-end; }
.xaHome input { accent-color:var(--xa-accent); }
.xaSplit{display:grid;grid-template-columns:minmax(160px,1fr) minmax(0,2.4fr);gap:14px;align-items:start}.xaHosts{gap:5px;padding:10px}.xaHosts .xaRow{padding:4px}.xaHosts>button,.xaPanel .xaSession{border:0;background:transparent;text-align:left;display:flex;align-items:center;gap:12px;width:100%}.xaHosts>button[aria-pressed=true]{background:color-mix(in srgb,var(--xa-accent) 21%,transparent)}.xaTree header{padding-bottom:16px;border-bottom:1px solid var(--xa-edge)}.xaTree details{border-top:1px solid var(--xa-edge);padding-top:10px}.xaTree summary{cursor:pointer;font-weight:600;padding:6px}.xaTree summary small{float:right}.xaSession small{margin-left:auto;border-radius:5px;background:var(--xa-edge);padding:2px 6px}.xaSession [data-agent=codex]{color:var(--xa-accent)}.xaSession [data-agent^=claude]{color:var(--dsw-alias-state-warn-label,var(--xa-muted))}.xaSession span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.xaPanel .xaError{color:var(--dsw-alias-state-error-primary,CanvasText);overflow-wrap:anywhere}
.xaChat{display:flex;flex-direction:column;gap:16px;min-height:0;height:calc(100dvh - 145px)}.xaChat>.xaBack{align-self:flex-start}.xaTranscript{flex:1;min-height:70px;overflow:auto;display:flex;flex-direction:column;gap:16px}.xaTranscript article{border-radius:10px;padding:12px 15px;max-width:86%;background:var(--xa-surface);align-self:flex-start}.xaTranscript article[data-role=user]{align-self:flex-end;background:color-mix(in srgb,var(--xa-accent) 22%,var(--xa-surface))}.xaTranscript article p{color:inherit;white-space:pre-wrap;overflow-wrap:anywhere;margin-top:5px}.xaComposer{padding:12px}.xaComposer textarea,.xaTree input{box-sizing:border-box;background:transparent;border:0;padding:6px}.xaComposer textarea{width:100%;resize:vertical;min-height:50px}.xaPanel .xaPrimary{background:var(--dsw-alias-label-primary,ButtonText);color:var(--dsw-alias-label-primary-inverted,ButtonFace)}.xaPanel .xaPrimary:hover:enabled{background:color-mix(in srgb,var(--dsw-alias-label-primary,ButtonText) 90%,var(--xa-surface))}.xaTree input{border:1px solid var(--xa-edge);border-radius:5px;min-width:0}
.xcodexManagedAgentButton[aria-expanded=true]{background:var(--dsw-alias-interactive-bg-hover,ButtonFace);color:var(--dsw-alias-label-primary,ButtonText)}.xcodexManagedAgentMenu{padding:10px}.xcodexManagedAgentItemIcon,.xcodexManagedAgentItemAvatar{width:22px;height:22px;flex-basis:22px}
.xaManagedSeat{
  --xa-gutter:var(--dsh-composer-side-clearance,16px);
  box-sizing:border-box;display:flex;flex-direction:column;align-items:center;min-width:0;width:100%;
  padding:0 var(--xa-gutter) 14px;margin-inline:auto
}
.xaManagedHeading{display:none}
.xcodexManagedQueueDock{
  --ink:var(--dsw-alias-label-primary,CanvasText);
  --sub:var(--dsw-alias-label-secondary,color-mix(in srgb,var(--ink) 64%,transparent));
  --line:var(--dsw-alias-border-l2,color-mix(in srgb,var(--ink) 14%,transparent));
  --paper:var(--dsw-alias-bg-layer-2,Canvas);
  --hover:var(--dsw-alias-interactive-bg-hover,color-mix(in srgb,var(--ink) 6%,transparent));
  box-sizing:border-box;width:100%;max-width:min(760px,var(--dsh-composer-card-max-width,760px));margin:0 0 10px;padding:4px 0 10px;border-bottom:1px solid var(--line)
}
.xcodexManagedQueueDock ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:4px}
.xcodexManagedQueueRow{display:flex;align-items:center;gap:10px;box-sizing:border-box;padding:6px 10px;border-radius:9px;background:color-mix(in srgb,var(--ink) 3%,transparent)}
.xcodexManagedQueuePreview{flex:1;min-width:0;color:var(--sub);font-size:13px;line-height:1.4;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.xcodexManagedQueueRow button{flex:none;width:24px;height:24px;border:0;border-radius:50%;background:transparent;color:var(--sub);font-size:16px;line-height:1;cursor:pointer}
.xcodexManagedQueueRow button:hover:enabled{background:var(--hover);color:var(--ink)}
.xcodexManagedQueueResume{width:100%;max-width:min(760px,var(--dsh-composer-card-max-width,760px));margin:0 0 10px;text-align:center}
.xcodexManagedQueueResume button{background:transparent;border:0;color:var(--dsw-alias-accent-label,#23996e);font:inherit;font-size:13px;font-weight:500;cursor:pointer;padding:4px 8px;border-radius:7px}
.xcodexManagedQueueResume button:hover:enabled{background:color-mix(in srgb,var(--dsw-alias-accent-label,#23996e) 10%,transparent)}
:is([data-content-phase=hero],[data-phase=hero]) .xaManagedSeat{padding-bottom:32px}
:is([data-content-phase=hero],[data-phase=hero]) .xaManagedHeading{display:flex;align-items:center;justify-content:center;gap:10px;margin:0 0 22px;font-size:23px;font-weight:600;line-height:1.3;letter-spacing:-.03em;color:var(--dsw-alias-label-primary,CanvasText)}
.xaManagedHeading img{width:26px;height:26px}
.xcodexManagedComposer{
  --ink:var(--dsw-alias-label-primary,CanvasText);
  --sub:var(--dsw-alias-label-secondary,color-mix(in srgb,var(--ink) 64%,transparent));
  --line:var(--dsw-alias-border-l2,color-mix(in srgb,var(--ink) 14%,transparent));
  --paper:var(--dsw-specific-input-major,var(--dsw-alias-bg-layer-2,Canvas));
  --hover:var(--dsw-alias-interactive-bg-hover,color-mix(in srgb,var(--ink) 6%,transparent));
  --green:#08754e;
  box-sizing:border-box;container-type:inline-size;position:relative;display:grid;grid-template-columns:minmax(0,1fr);
  width:100%;max-width:min(760px,var(--dsh-composer-card-max-width,760px));min-width:0;gap:10px;padding:17px 14px 12px;border:1px solid var(--line);border-radius:20px;
  background:var(--paper);color:var(--ink);font:inherit;box-shadow:var(--dsw-elevation-soft,0 2px 7px #00000008,0 1px 2px #00000005);
  transition:border-color .16s,box-shadow .16s
}
:is([data-content-phase=hero],[data-phase=hero]) .xcodexManagedComposer{max-width:min(760px,var(--dsh-composer-card-max-width,760px))}
.xcodexManagedComposer:focus-within{border-color:color-mix(in srgb,var(--ink) 24%,transparent);box-shadow:0 3px 12px #0000000b}
.xcodexManagedComposer[data-dragging=true]{outline:2px dashed #23996e;outline-offset:-4px;background:color-mix(in srgb,#23996e 7%,var(--paper))}
.xcodexManagedComposerInput{box-sizing:border-box;display:block;width:100%;field-sizing:content;min-height:45px;max-height:var(--dsh-composer-text-max-height,260px);overflow-y:auto;resize:none;background:transparent;border:0;outline:none;padding:0 6px;font:inherit;font-size:var(--dsh-content-font-size,15px);line-height:1.55;color:inherit;caret-color:currentColor}
.xcodexManagedComposerInput::placeholder{color:var(--dsw-alias-label-tertiary,var(--sub));opacity:.86}
.xcodexManagedComposerActions{display:flex;align-items:center;gap:8px;min-width:0}
.xcodexManagedComposer button{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;flex:none;gap:6px;color:inherit;background:transparent;border:0;border-radius:18px;cursor:pointer;font:inherit;font-size:13px;line-height:18px;padding:0;transition:background .14s}
.xcodexManagedComposer button:focus-visible{outline:2px solid #23996e;outline-offset:2px}
.xcodexManagedComposer button:disabled{cursor:default;opacity:.55}
.xcodexManagedComposer button:hover:enabled,.xcodexManagedComposer button[aria-expanded=true]{background:var(--hover)}
.xcodexManagedComposer .xaAttach,.xcodexManagedComposer .xaSend,.xcodexManagedComposer .xaStop{width:34px;height:34px;border-radius:50%}
.xcodexManagedComposer .xaAttach{border:1px solid var(--line)}
.xcodexManagedComposer .xaSend{background:var(--green);color:white}
.xcodexManagedComposer .xaSend:hover:enabled{background:#065d40}
.xcodexManagedComposer .xaSend:disabled{background:color-mix(in srgb,var(--ink) 9%,transparent);color:var(--sub);opacity:1}
.xcodexManagedComposer .xaStop{background:var(--hover)}
.xcodexManagedComposer .xaComposerSpace{flex:1}
.xcodexManagedComposer .xaSignature{display:flex;align-items:center;gap:5px;letter-spacing:-.02em;font-size:12px;font-weight:500;color:var(--sub);margin:0 7px;white-space:nowrap}
.xcodexManagedComposer .xaSignature img{border-radius:4px}
.xcodexManagedComposer .xaSrOnly{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden;white-space:nowrap}
.xcodexManagedComposerActions small{font-size:12px;color:var(--sub);white-space:nowrap}
.xcodexManagedComposerImages{display:flex;gap:9px;flex-wrap:wrap;padding:1px 5px}
.xcodexManagedComposerImage{position:relative;display:inline-flex;width:58px;height:58px;border-radius:11px;border:1px solid var(--line)}
.xcodexManagedComposerImage img{width:100%;height:100%;object-fit:cover;border-radius:inherit}
.xcodexManagedComposerImage button,.xcodexManagedComposerImage button:hover:enabled{position:absolute;top:-5px;right:-5px;width:19px;height:19px;background:var(--ink);color:var(--paper);border:1px solid var(--paper);font-size:15px}
.xcodexManagedComposerModel{display:flex;flex-direction:column;align-items:flex-start;min-width:0;flex:0 1 auto;max-width:55%}
.xcodexManagedComposerModel:has([data-kind=effort]) .xcodexManagedComposerModelButton{padding-block:3px;border-radius:7px}
.xcodexManagedComposerModelButton[data-kind=effort]{color:var(--sub);font-size:12px;font-weight:400}
.xcodexManagedComposerModelMenu strong{padding:6px 11px;font-size:12px;color:var(--sub);font-weight:500}
.xcodexManagedComposerModelMenu[data-kind=effort]{width:min(196px,calc(100% - 24px))}
.xcodexManagedComposerModel:has([data-kind=effort]) .xcodexManagedComposerModelMenu{bottom:66px}
.xcodexManagedComposer .xcodexManagedComposerModelButton{display:block;text-align:start;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;position:relative;padding:7px 26px 7px 10px;font-weight:500}
.xcodexManagedComposerModelButton:after{content:'';position:absolute;right:11px;top:calc(50% - 4px);width:5px;height:5px;border:solid var(--sub);border-width:0 1.5px 1.5px 0;transform:rotate(45deg)}
.xcodexManagedComposerModelMenu{position:absolute;bottom:53px;left:12px;z-index:20;width:min(276px,calc(100% - 24px));box-sizing:border-box;max-height:min(300px,38vh);overflow:auto;display:grid;grid-template-columns:minmax(0,1fr);gap:2px;padding:6px;border:1px solid var(--line);border-radius:15px;background:var(--dsw-alias-bg-layer-2,Canvas);box-shadow:0 8px 32px #0002,0 2px 6px #0001}
.xcodexManagedComposerModelMenu button[role=menuitem]{justify-content:flex-start;text-align:start;border-radius:9px;padding:8px 12px;overflow-wrap:anywhere}
.xcodexManagedComposerModelMenu button[aria-pressed=true]{background:color-mix(in srgb,#22a575 11%,transparent);font-weight:500}
.xcodexManagedComposerModelMenu button[aria-pressed=true]:after{content:'\u2713';margin-inline-start:auto;color:#22a575}
.xcodexManagedComposerModelMenu [role=status]{color:var(--sub);font-size:12px;padding:6px 10px}
.xcodexManagedComposer .xaError{color:var(--dsw-alias-state-error-primary,#d55149);overflow-wrap:anywhere;margin:0 6px;font-size:13px;line-height:1.5}
@container(max-width:410px){.xcodexManagedComposerActions .xaSignature{display:none}.xcodexManagedComposerActions{gap:3px}.xcodexManagedComposerModel{max-width:48%}}
.xaConversation{display:grid;grid-template-columns:minmax(170px,1fr) minmax(0,2.5fr);gap:18px;align-items:start}.xaConversation>.xaTree{max-height:calc(100dvh - 145px);overflow:auto}.xaPanel .xaSession[aria-current=page]{background:color-mix(in srgb,var(--xa-accent) 20%,transparent)}
@container(max-width:750px){.xaConversation{display:block}.xaConversation>.xaTree{display:none}}
@container(max-width:600px){.xaSplit{grid-template-columns:1fr}.xaContent{padding:16px}.xaSwitch{margin-left:0}.xaHosts{max-height:200px;overflow:auto}.xaCard{padding:14px}}
`;

  // packages/plugin/src/client/shell.ts
  function installStyle(clientModuleId2) {
    let style = document.createElement("style");
    return style.dataset.plugin = clientModuleId2, style.dataset.pluginCss = "xcodex-remote", style.textContent = [
      ".xcodexManagedAgentCreate{position:relative}.xcodexManagedAgentButton{display:flex;align-items:center;gap:6px;min-height:32px;padding:6px 10px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;text-align:left;cursor:pointer}.xcodexManagedAgentButton:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}.xcodexManagedAgentButton:disabled{opacity:.45;cursor:default}.xcodexManagedAgentButton:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}",
      ".xcodexManagedAgentMenu{position:absolute;bottom:calc(100% + 8px);left:0;width:264px;max-width:calc(100vw - 24px);max-height:min(420px,70vh);overflow:auto;padding:6px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-2,Canvas);box-shadow:var(--dsw-elevation-prominent,none);z-index:20;animation:xcodexManagedAgentMenuIn .16s cubic-bezier(.25,1,.5,1)}@keyframes xcodexManagedAgentMenuIn{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}@media(prefers-reduced-motion:reduce){.xcodexManagedAgentMenu{animation:none}}",
      '.xcodexManagedAgentField{padding:6px 6px 8px}.xcodexManagedAgentFieldLabel{display:block;margin-bottom:5px;color:var(--dsw-alias-label-tertiary);font-size:11px;font-weight:500;line-height:1.4}.xcodexManagedAgentSelect{appearance:none;-webkit-appearance:none;box-sizing:border-box;display:block;width:100%;height:32px;padding:0 28px 0 10px;border:.5px solid var(--dsw-alias-border-l4);border-radius:8px;background-color:var(--dsw-alias-bg-layer-3);background-image:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2712%27 height=%2712%27 viewBox=%270 0 12 12%27%3E%3Cpath d=%27M2.5 4.5L6 8l3.5-3.5%27 fill=%27none%27 stroke=%27%23888%27 stroke-width=%271.5%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 9px center;background-size:12px;color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;line-height:30px;text-overflow:ellipsis;white-space:nowrap;overflow:hidden;cursor:pointer;transition:border-color .15s}.xcodexManagedAgentSelect:hover:not(:disabled){border-color:var(--dsw-alias-label-dimmed)}.xcodexManagedAgentSelect:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}.xcodexManagedAgentSelect:disabled{opacity:.5;cursor:default}',
      ".xcodexManagedAgentList{display:flex;flex-direction:column;gap:2px;padding:2px 0}.xcodexManagedAgentItem{display:flex;align-items:center;gap:10px;width:100%;min-height:38px;padding:7px 10px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;font-weight:500;text-align:left;cursor:pointer;transition:background .12s}.xcodexManagedAgentItem:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}.xcodexManagedAgentItem:disabled{opacity:.45;cursor:default}.xcodexManagedAgentItem:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}.xcodexManagedAgentItemIcon{width:18px;height:18px;flex:0 0 18px;border-radius:4px;object-fit:contain}.xcodexManagedAgentItemAvatar{width:18px;height:18px;flex:0 0 18px;display:inline-flex;align-items:center;justify-content:center;border-radius:5px;background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:600}.xcodexManagedAgentItemHint{flex:0 0 auto;margin-left:auto;color:var(--dsw-alias-label-tertiary);font-size:15px;line-height:1;opacity:0;transition:opacity .12s}.xcodexManagedAgentItem:hover:not(:disabled) .xcodexManagedAgentItemHint{opacity:1}",
      ".xcodexManagedAgentSpinner{width:14px;height:14px;flex:0 0 14px;border:2px solid var(--dsw-alias-border-l2);border-top-color:var(--dsw-alias-brand-primary);border-radius:50%;animation:xcodexManagedAgentSpin .7s linear infinite}@keyframes xcodexManagedAgentSpin{to{transform:rotate(360deg)}}@media(prefers-reduced-motion:reduce){.xcodexManagedAgentSpinner{animation:none}}.xcodexManagedAgentStatus{display:flex;align-items:center;gap:8px;padding:10px;color:var(--dsw-alias-label-secondary);font-size:12px}.xcodexManagedAgentEmpty{padding:10px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.5}.xcodexManagedAgentError{margin:4px 6px 6px;padding:8px 10px;border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 10%,transparent);color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:1.45;overflow-wrap:anywhere}",
      ".xcodexManagedAgentFooter{margin-top:4px;padding-top:4px;border-top:1px solid var(--dsw-alias-border-l2)}.xcodexManagedAgentReload{display:flex;align-items:center;gap:8px;width:100%;min-height:32px;padding:6px 10px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;text-align:left;cursor:pointer}.xcodexManagedAgentReload:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}.xcodexManagedAgentReload:disabled{opacity:.45;cursor:default}.xcodexManagedAgentReload:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}.xcodexManagedAgentReloadIcon{width:13px;height:13px;flex:0 0 13px}",
      ".xcodexRemoteConnectedPanelHeader{display:flex;align-items:baseline;justify-content:space-between;flex-wrap:wrap;gap:6px 12px;margin-bottom:6px}.xcodexRemoteConnectedPanelHeader .xcodexRemoteConnectedPanelTitle{margin-bottom:0}",
      ".xcodexRemoteHostNameLine{display:flex;align-items:center;flex-wrap:wrap;gap:8px}",
      ".xcodexRemoteServerNotice{font-size:12px;line-height:1.5;white-space:normal;overflow-wrap:anywhere}.xcodexRemoteServerNotice.isWarning{color:var(--dsw-alias-state-warning-primary,#946200)}.xcodexRemoteServerNotice.isError{color:var(--dsw-alias-state-error-primary)}.xcodexRemoteServerNotice.isRestored{color:var(--dsw-alias-state-success-primary)}",
      // Browser navigation still targets the Desktop machine until Harness exposes
      // a Remote URL resolver. Hide the native guide entry in Remote mode only.
      'html.xcodexRemoteBrowserUnavailable [data-sidebar-right-guide-entry="browser"]{display:none!important}',
      'html.xcodexRemoteTargetActive button[aria-label="\u6DFB\u52A0\u5DE5\u4F5C\u533A"],html.xcodexRemoteTargetActive button[aria-label="Add workspace"]{display:none!important}',
      'html.xcodexRemoteCodexTargetActive [data-composer-card] button[aria-haspopup="listbox"][aria-label="\u6307\u4EE4"],html.xcodexRemoteCodexTargetActive [data-composer-card] button[aria-haspopup="listbox"][aria-label="Commands"]{display:none!important}',
      "[data-xcodex-remote-hidden-action]{display:none!important}",
      // The 0.1.6 right sidebar occupies the same shell header area as the
      // remote status strip. Hide the strip while that sidebar is expanded;
      // the sidebar itself remains the active context for terminal/files.
      ":has([data-sidebar-right-open]) .xcodexRemoteSessionHeader{display:none!important}",
      // TerminalRecovery renders a retry action in the conversation header.
      // A failed remote terminal is reported when its tab is opened/closed;
      // keeping this background recovery action out of the top-left header
      // avoids overlapping the session controls.
      '[title^="\u6062\u590D\u7EC8\u7AEF\u5931\u8D25"],[title^="Terminal recovery failed"]{display:none!important}',
      ".xcodexRemoteTerminalUnavailable{box-sizing:border-box;margin:12px;padding:12px 14px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-2);font-size:13px;line-height:1.5}",
      ".xcodexRemoteModeButton{min-height:36px;border:0;background:transparent;color:var(--dsw-alias-label-primary);display:flex;align-items:center;gap:8px;padding:0 10px;border-radius:8px}.xcodexRemoteModeButton:is(button){cursor:pointer}",
      ".xcodexRemoteModeButton:is(button):hover{background:var(--dsw-alias-interactive-bg-hover)}",
      // The official sidebar.footer.action slot owns the surrounding layout.
      // Style only our entry so other footer actions, usage and Settings keep
      // their host-defined geometry, including third-party sidebar variants.
      // Match native workspace rows: 8px inset, 16px icon slot and 6px label gap.
      ".xcodexRemoteSidebarEntry{box-sizing:border-box;flex:none;width:36px;min-width:36px;display:block}.xcodexRemoteSidebarEntry .xcodexRemoteModeButton{box-sizing:border-box;width:36px;height:36px;min-height:36px;justify-content:center;gap:0;padding:0;border-radius:50%}.xcodexRemoteSidebarEntry.isWide{flex:0 1 auto;width:fit-content;min-width:36px;max-width:100%;height:36px;margin:0}.xcodexRemoteSidebarEntry.isWide .xcodexRemoteModeButton{width:auto;max-width:100%;min-width:0;justify-content:flex-start;gap:6px;padding:0 8px;border-radius:8px;font:inherit;font-size:14px;line-height:20px;text-align:start}.xcodexRemoteSidebarLabel{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.xcodexRemoteSidebarEntry.isRail{height:36px}.xcodexRemoteSidebarEntry.isActive .xcodexRemoteComputerIcon{color:var(--dsw-alias-brand-primary)}.xcodexRemoteSidebarEntry .xcodexRemoteModeButton:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}.xcodexRemoteSidebarEntry .xcodexRemoteModeButton:disabled{opacity:.45;cursor:default}",
      ".xcodexRemoteComputerIcon{box-sizing:border-box;width:18px;height:18px;flex:0 0 18px;color:var(--dsw-alias-label-secondary)}.xcodexRemoteSidebarEntry.isWide .xcodexRemoteComputerIcon{width:16px;height:16px;flex-basis:16px}",
      // Compact entry: the same button portalled to the end of the host account row.
      ".xcodexRemoteAccountEntry{display:inline-flex;align-items:center;flex:none}.xcodexRemoteAccountEntry .xcodexRemoteAccountEntryButton{box-sizing:border-box;width:26px;height:26px;min-width:26px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);display:inline-flex;align-items:center;justify-content:center;padding:0;cursor:pointer}.xcodexRemoteAccountEntry .xcodexRemoteAccountEntryButton:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}.xcodexRemoteAccountEntry .xcodexRemoteAccountEntryButton:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:0}.xcodexRemoteAccountEntry .xcodexRemoteAccountEntryButton:disabled{opacity:.45;cursor:default}.xcodexRemoteAccountEntry.isActive .xcodexRemoteComputerIcon{color:var(--dsw-alias-brand-primary)}",
      // Segmented control for the entry style; scoped through the group because the
      // page body rule for bare buttons outranks a single class.
      ".xcodexRemoteEntryStyleChoices{flex:0 0 auto;display:inline-flex;align-items:center;gap:2px;padding:2px;border-radius:8px;border:.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-3)}.xcodexRemoteEntryStyleChoices>button{box-sizing:border-box;border:0;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:18px;padding:3px 10px;border-radius:6px;white-space:nowrap;cursor:pointer}.xcodexRemoteEntryStyleChoices>button:hover:not(:disabled):not(.isSelected){color:var(--dsw-alias-label-primary)}.xcodexRemoteEntryStyleChoices>button.isSelected{background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary)}.xcodexRemoteEntryStyleChoices>button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}.xcodexRemoteEntryStyleChoices>button:disabled{opacity:.45;cursor:default}",
      // Keep Exit in flow: an absolute action and reserved padding can overlap
      // the icon or adjacent plugins when the host shrinks this flex item.
      ".xcodexRemoteSidebarEntry.isWide.isActive{display:flex;align-items:center}.xcodexRemoteSidebarEntry.isWide.isActive .xcodexRemoteModeButton{flex:1 1 auto;width:auto;overflow:hidden;padding:0}.xcodexRemoteSidebarEntry.isWide.isActive .xcodexRemoteComputerIcon{margin-inline-start:8px}.xcodexRemoteExitLink{margin-inline-start:auto;flex:0 0 36px;min-width:36px;height:36px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);padding:0;font:inherit;font-size:12px;line-height:20px;white-space:nowrap;cursor:pointer}.xcodexRemoteExitLink:hover:not(:disabled){color:var(--dsw-alias-label-primary);text-decoration:underline}.xcodexRemoteExitLink:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}.xcodexRemoteExitLink:disabled{opacity:.45;cursor:default}",
      // The strip sits inside the 40px Windows caption row, which the shell declares as the
      // window drag region. Without an explicit opt-out every press starts a window drag and
      // never reaches these buttons; the shell's own caption controls (sidebar toggle, new
      // session, the caption menus) opt out of that region the same way.
      '.xcodexRemoteSessionHeader{position:fixed;z-index:25;-webkit-app-region:no-drag;top:12px;left:50%;transform:translateX(-50%);max-width:calc(100vw - 360px);height:28px;display:inline-flex;align-items:center;gap:7px;color:var(--dsw-alias-label-secondary);font-size:12px;white-space:nowrap}.xcodexRemoteSessionHeader>svg{width:15px;height:15px;flex:0 0 auto}.xcodexRemoteSessionTarget{min-width:0;max-width:260px;overflow:hidden;text-overflow:ellipsis}.xcodexRemoteNetwork{flex:0 0 auto;border:0;background:transparent;color:inherit;font:inherit;padding:3px 2px;display:inline-flex;align-items:center;gap:5px;cursor:pointer}.xcodexRemoteNetwork:hover:not(:disabled){color:var(--dsw-alias-label-primary);text-decoration:underline}.xcodexRemoteNetwork:disabled{cursor:default}.xcodexRemoteNetwork>i{width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-label-tertiary)}.xcodexRemoteNetwork.isOnline>i{background:var(--dsw-alias-state-success-primary)}.xcodexRemoteNetwork.isOffline{color:var(--dsw-alias-state-error-primary)}.xcodexRemoteNetwork.isOffline>i{background:currentColor}.xcodexRemoteEncrypted{flex:0 0 auto;color:var(--dsw-alias-label-tertiary)}.xcodexRemoteHeaderExitLink{flex:0 0 auto;border:0;background:transparent;color:var(--dsw-alias-label-secondary);padding:3px 2px;font:inherit;text-decoration:none;cursor:pointer}.xcodexRemoteHeaderExitLink:hover{text-decoration:underline;color:var(--dsw-alias-label-primary)}.xcodexRemoteHeaderExitLink:disabled{opacity:.45;cursor:default;text-decoration:none}.xcodexRemoteNetwork:focus-visible,.xcodexRemoteHeaderExitLink:focus-visible,.xcodexRemoteRoutePanel>header button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}.xcodexRemoteRouteBackdrop{position:fixed;inset:0;z-index:26;-webkit-app-region:no-drag}.xcodexRemoteRoutePanel{box-sizing:border-box;position:absolute;top:48px;right:28px;width:min(680px,calc(100vw - 32px));max-height:calc(100vh - 72px);overflow:auto;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);border-radius:12px;padding:16px;white-space:normal}.xcodexRemoteRoutePanel>header{position:sticky;top:-16px;z-index:1;display:flex;align-items:center;justify-content:space-between;margin:-16px -16px 0;padding:16px;background:var(--dsw-alias-bg-layer-1)}.xcodexRemoteRoutePanel>header strong{font-size:14px}.xcodexRemoteRoutePanel>header button{width:28px;height:28px;border:0;border-radius:7px;background:transparent;color:inherit;font-size:20px;cursor:pointer}.xcodexRemoteRoutePanel>header button:hover{background:var(--dsw-alias-interactive-bg-hover)}.xcodexRemoteRoutePanel ol{display:flex;align-items:stretch;margin:12px 0 0;padding:0 0 16px;border-bottom:1px solid var(--dsw-alias-border-l2);list-style:none}.xcodexRemoteRoutePanel li{position:relative;min-width:0;flex:1;display:flex;flex-direction:column;gap:4px;padding-right:20px}.xcodexRemoteRoutePanel li:not(:last-child)::after{content:"\u2192";position:absolute;right:7px;top:21px;color:var(--dsw-alias-label-tertiary)}.xcodexRemoteRoutePanel li small{color:var(--dsw-alias-label-tertiary)}.xcodexRemoteRoutePanel li strong,.xcodexRemoteRoutePanel li span{overflow:hidden;text-overflow:ellipsis}.xcodexRemoteRoutePanel li strong{font-size:13px}.xcodexRemoteRoutePanel li span{color:var(--dsw-alias-label-secondary);font-size:11px}.xcodexRemoteRouteSection{padding-top:16px}.xcodexRemoteRouteSection h3{margin:0 0 10px;font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary)}.xcodexRemoteRouteSection dl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 24px;margin:0}.xcodexRemoteRouteSection dl>div{min-width:0;display:grid;grid-template-columns:minmax(104px,auto) minmax(0,1fr);gap:10px;padding:7px 0;border-bottom:1px solid var(--dsw-alias-border-l2);font-size:12px;line-height:1.45}.xcodexRemoteRouteSection dt{color:var(--dsw-alias-label-tertiary)}.xcodexRemoteRouteSection dd{min-width:0;margin:0;text-align:right;overflow-wrap:anywhere}.xcodexRemoteRouteSection dd.isMono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px}.xcodexRemoteRoutePanel>p{margin:16px 0 0;padding-top:12px;border-top:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.5}@media(max-width:620px){.xcodexRemoteSessionHeader{top:8px;max-width:calc(100vw - 112px)}.xcodexRemoteSessionHeader>svg{display:none}.xcodexRemoteSessionTarget{max-width:130px}.xcodexRemoteEncrypted{display:none}.xcodexRemoteRoutePanel{top:42px;right:12px;max-height:calc(100vh - 56px)}.xcodexRemoteRoutePanel ol{flex-direction:column;gap:18px}.xcodexRemoteRoutePanel li:not(:last-child)::after{content:"\u2193";top:auto;right:auto;bottom:-16px;left:3px}.xcodexRemoteRouteSection dl{grid-template-columns:1fr}.xcodexRemoteRouteSection dl>div{grid-template-columns:1fr;gap:2px}.xcodexRemoteRouteSection dd{text-align:left}}',
      ".xcodexRemoteSessionHeader{left:auto;right:148px;transform:none;max-width:calc(100vw - 420px)}@media(max-width:760px){.xcodexRemoteSessionHeader{left:auto;right:104px;transform:none;max-width:calc(100vw - 124px)}}",
      ".xcodexRemoteHostReferencePanel{position:fixed;z-index:2147483000;top:56px;right:20px;bottom:auto;width:min(380px,calc(100vw - 40px));box-sizing:border-box;padding:16px;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);border-radius:12px;box-shadow:0 12px 36px var(--dsw-alias-shadow-l2);}.xcodexRemoteHostReferencePanel header{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}.xcodexRemoteHostReferencePanel header button{border:0;background:transparent;color:inherit;font-size:20px;cursor:pointer}.xcodexRemoteHostReferencePanel dl{margin:0}.xcodexRemoteHostReferencePanel dl>div{display:grid;grid-template-columns:80px minmax(0,1fr);gap:12px;padding:8px 0;border-bottom:1px solid var(--dsw-alias-border-l2)}.xcodexRemoteHostReferencePanel dt{color:var(--dsw-alias-label-tertiary)}.xcodexRemoteHostReferencePanel dd{margin:0;overflow-wrap:anywhere}.xcodexRemoteHostReferencePanel .isMono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px}",
      ".xcodexRemoteModeButton:focus-visible,.xcodexRemotePage button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}",
      ".xcodexRemotePage{width:min(720px,100%);max-height:min(760px,calc(100vh - 40px));display:flex;flex-direction:column;background:var(--dsw-alias-bg-base,var(--dsw-alias-bg-layer-1));color:var(--dsw-alias-label-primary);border-radius:14px;box-shadow:0 24px 64px rgba(0,0,0,.35);overflow:hidden;animation:xcodexRemotePageIn .18s cubic-bezier(.25,1,.5,1);-webkit-app-region:no-drag}",
      ".xcodexRemotePageHeader{min-height:72px;display:flex;align-items:center;justify-content:space-between;gap:24px;padding:14px 24px;border-bottom:1px solid var(--dsw-alias-border-l2);-webkit-app-region:no-drag}.xcodexRemotePageIntro{min-width:0;flex:1;-webkit-app-region:no-drag}.xcodexRemotePageHeader strong{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:18px;line-height:1.4}.xcodexRemotePageHeader p{min-width:0;max-width:70ch;margin:3px 0 0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:1.5}.xcodexRemoteStarLink{-webkit-app-region:no-drag}.xcodexRemotePageActions{flex:0 0 auto;display:flex;align-items:center;gap:4px;-webkit-app-region:no-drag;pointer-events:auto}.xcodexRemotePageActions>button{height:40px;display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;border:0;border-radius:8px;background:transparent;color:inherit;line-height:1;cursor:pointer;-webkit-app-region:no-drag;pointer-events:auto}.xcodexRemotePageActions>button:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}.xcodexRemotePageActions>button:disabled{opacity:.45;cursor:default}.xcodexRemotePageBack,.xcodexRemotePageRefresh{min-width:48px;padding:0 10px;font:inherit;font-size:13px}.xcodexRemotePageBack{color:var(--dsw-alias-label-secondary)!important}.xcodexRemotePageClose{width:40px;padding:0;font-size:24px}",
      ".xcodexRemotePageBody{padding:24px;overflow:auto;display:flex;flex-direction:column;gap:24px}.xcodexRemotePageBody button{font:inherit;color:inherit}",
      ".xcodexRemotePageTitleRow{display:flex;align-items:center;gap:10px;min-width:0}.xcodexRemotePageTitleRow>strong{min-width:0;flex:0 1 auto}.xcodexRemoteStarLink{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary);font-size:12px;font-weight:400;text-decoration:none}.xcodexRemoteStarLink:hover{color:var(--dsw-alias-label-primary);text-decoration:underline;text-underline-offset:3px}.xcodexRemoteStarLink:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:3px;border-radius:3px}",
      // Registry update link inside the modal's account footer row, and the mini
      // upgrade affordances on the sidebar entry buttons. The host-row
      // "update available" marker stays plain text inside the joined detail string.
      ".xcodexRemoteAccountUpdate{flex:0 0 auto;color:var(--dsw-alias-brand-primary);font-size:12px;font-weight:500;white-space:nowrap;text-decoration:none}.xcodexRemoteAccountUpdate:hover{color:var(--dsw-alias-brand-primary);text-decoration:underline;text-underline-offset:3px}.xcodexRemoteAccountUpdate:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:3px;border-radius:3px}",
      // Update affordances in the host's own update-indicator look: the labeled
      // sidebar entry button (full width again, as before cab95ec) carries the
      // DesktopUpdateIndicator palette (8% brand fill, 20% brand border, 12px/500
      // suffix); icon-only rail/compact entries get the official 6px brand dot.
      ".xcodexRemoteSidebarEntry.isWide.hasUpdate .xcodexRemoteModeButton{border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary-new-colorprimary-new-color,var(--dsw-alias-brand-primary)) 20%,transparent);background:color-mix(in srgb,var(--dsw-alias-brand-primary-new-colorprimary-new-color,var(--dsw-alias-brand-primary)) 8%,transparent);color:var(--dsw-alias-brand-primary-new-colorprimary-new-color,var(--dsw-alias-brand-primary));font-weight:500}.xcodexRemoteSidebarEntry .xcodexRemoteModeButton,.xcodexRemoteAccountEntry .xcodexRemoteAccountEntryButton{position:relative}.xcodexRemoteUpdateSuffix{flex:0 0 auto;margin-left:auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;line-height:18px;font-weight:500}.xcodexRemoteUpdateDot{position:absolute;inset-inline-end:2px;top:2px;width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-brand-primary-new-colorprimary-new-color,var(--dsw-alias-brand-primary))}",
      ".xcodexRemoteSectionHeading{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:10px}.xcodexRemoteSectionTitle{min-width:0;display:flex;align-items:center;gap:10px}.xcodexRemoteSectionTitle>strong{font-size:14px}.xcodexRemoteManageHosts{color:var(--dsw-alias-label-secondary);font-size:12px;text-decoration:none;white-space:nowrap}.xcodexRemoteManageHosts:hover{color:var(--dsw-alias-label-primary);text-decoration:underline}.xcodexRemoteSectionActions{display:flex;align-items:center;gap:14px}.xcodexRemoteSectionActions>button{border:0;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;padding:5px 0;font-size:12px}.xcodexRemoteSectionActions>button:hover:not(:disabled){color:var(--dsw-alias-label-primary);text-decoration:underline}",
      ".xcodexRemoteSectionTitle{flex:1}.xcodexRemoteSectionTitle>.xcodexRemoteConnectedMenu{margin-left:auto}",
      '.xcodexRemoteAcpSetting{display:block!important;width:100%;padding:0}.xcodexRemoteAcpSetting>summary{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;cursor:pointer;list-style:none}.xcodexRemoteAcpSetting>summary::-webkit-details-marker{display:none}.xcodexRemoteAcpSetting>summary::after{content:"\u2304";color:var(--dsw-alias-label-secondary);transition:transform .18s ease-out}.xcodexRemoteAcpSetting[open]>summary::after{transform:rotate(180deg)}.xcodexRemoteAcpSummaryText{min-width:0}.xcodexRemoteAcpSummaryText strong{display:block}.xcodexRemoteAcpSummaryText p{margin:4px 0 0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.4}.xcodexRemoteAcpCheckLink{grid-column:2;grid-row:1;color:var(--dsw-alias-brand-primary);font-size:12px;text-decoration:underline;text-underline-offset:3px}.xcodexRemoteAcpCheckLink:hover{color:var(--dsw-alias-label-primary)}.xcodexRemoteAcpCheckResult{grid-column:3;grid-row:1;font-size:11px;line-height:1.4;white-space:nowrap}.xcodexRemoteAcpCheckResult.isPassed{color:var(--dsw-alias-state-success-primary)}.xcodexRemoteAcpCheckResult.isFailed{color:var(--dsw-alias-state-danger-primary)}.xcodexRemoteAcpList{display:flex;flex-direction:column;gap:0;margin-top:12px;padding-top:0;border-top:0}.xcodexRemoteAcpList>.xcodexRemoteAuthorizationSetting{display:grid;width:100%;grid-template-columns:minmax(0,1fr) auto auto auto auto;align-items:center;column-gap:18px;line-height:1.4}.xcodexRemoteAcpList>.xcodexRemoteAuthorizationSetting>span:first-child{min-width:0;line-height:1.4}.xcodexRemoteAcpList>.xcodexRemoteAuthorizationSetting>input{grid-column:4;grid-row:1}',
      ".xcodexRemoteAcpAddLink{align-self:flex-start;margin-top:12px;color:var(--dsw-alias-brand-primary);font-size:12px;text-decoration:underline;text-underline-offset:3px}.xcodexRemoteAcpAddForm{display:grid;grid-template-columns:minmax(100px,.8fr) minmax(140px,1fr) minmax(100px,1fr) auto;gap:8px;margin-top:12px}.xcodexRemoteAcpAddForm input{min-width:0;height:34px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-2);color:inherit;padding:0 10px}.xcodexRemoteAcpAddForm button{border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary);padding:0 12px;cursor:pointer;font:inherit;font-size:12px}.xcodexRemoteAcpAddForm button:hover{background:var(--dsw-alias-interactive-bg-hover)}.xcodexRemoteAcpRemoveLink{grid-column:3;grid-row:1;color:var(--dsw-alias-label-secondary);font-size:12px;text-decoration:underline;text-underline-offset:3px}.xcodexRemoteAcpRemoveLink:hover{color:var(--dsw-alias-state-danger-primary)}",
      ".xcodexRemoteAcpCheckResult.isPassed,.xcodexRemoteAcpCheckResult.isFailed{color:var(--dsw-alias-label-secondary)}",
      ".xcodexRemoteAcpList>.xcodexRemoteAuthorizationSetting{grid-template-columns:minmax(0,1fr) auto 40px 56px;column-gap:18px}.xcodexRemoteAcpCheckCell{grid-column:2;display:flex;align-items:center;gap:10px;min-width:0}.xcodexRemoteAcpCheckLink,.xcodexRemoteAcpRemoveLink{justify-self:start}.xcodexRemoteAcpCheckResult{position:static}",
      ".xcodexRemoteAcpCheckLink.isPassed{color:var(--dsw-alias-state-success-primary)}.xcodexRemoteAcpCheckLink.isFailed{color:var(--dsw-alias-state-danger-primary)}.xcodexRemoteAcpCheckLink.isChecking{color:var(--dsw-alias-label-secondary)}.xcodexRemoteAcpInstallLink{color:var(--dsw-alias-brand-primary);font-size:12px;text-decoration:underline;text-underline-offset:3px;cursor:pointer;white-space:nowrap}.xcodexRemoteAcpInstallLink.isInstalling{color:var(--dsw-alias-label-secondary);pointer-events:none}",
      ".xcodexRemoteCancelWorkspace{min-height:36px;border:0;background:transparent;color:var(--dsw-alias-label-secondary);padding:6px 0;cursor:pointer}.xcodexRemoteCancelWorkspace:hover:not(:disabled){color:var(--dsw-alias-label-primary);text-decoration:underline}.xcodexRemoteCancelWorkspace:disabled{opacity:.5;cursor:default}",
      '.xcodexRemoteHostList{display:flex;flex-direction:column;border-top:1px solid var(--dsw-alias-border-l2);max-height:296px;overflow-y:auto;overscroll-behavior:contain;scrollbar-gutter:stable}.xcodexRemoteHostList.isCollapsed{max-height:none;overflow-y:visible}.xcodexRemoteHostList>button{min-height:58px;flex:0 0 auto;display:flex;align-items:center;justify-content:space-between;gap:16px;text-align:left;border:0;border-bottom:1px solid var(--dsw-alias-border-l2);background:transparent;padding:10px 20px 10px 4px;cursor:pointer}.xcodexRemoteHostList>button:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}.xcodexRemoteHostList>button:disabled{opacity:.5;cursor:default}.xcodexRemoteHostList>button[aria-current="true"]{background:var(--dsw-alias-interactive-bg-hover)}.xcodexRemoteHostList>button>span{min-width:0;display:flex;flex-direction:column;gap:3px}.xcodexRemoteHostList>button strong{font-size:14px;font-weight:500}.xcodexRemoteHostList small{color:var(--dsw-alias-label-secondary);font-size:12px}',
      '.xcodexRemoteConnectedMenu{position:relative;flex:0 0 auto;margin-right:4px}.xcodexRemoteConnectedCount{appearance:none;display:inline-flex;align-items:center;justify-content:center;height:22px;border:0;border-radius:999px;background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-secondary);box-shadow:0 1px 2px rgba(0,0,0,.18),0 0 0 1px rgba(255,255,255,.04) inset;padding:0 10px;font:inherit;font-size:11px;font-weight:500;line-height:17px;white-space:nowrap;cursor:default}.xcodexRemoteConnectedCount.isOnline{color:var(--dsw-alias-state-success-primary)}.xcodexRemoteConnectedCount.isInteractive{cursor:pointer}.xcodexRemoteConnectedCount.isInteractive:hover{filter:brightness(1.08)}.xcodexRemoteConnectedCount:disabled{opacity:1;cursor:default}.xcodexRemoteConnectedCount:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}.xcodexRemoteConnectedPanel{position:absolute;top:calc(100% + 8px);right:0;z-index:4;width:min(320px,calc(100vw - 48px));max-height:min(280px,40vh);overflow:auto;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-2);box-shadow:0 10px 28px rgba(0,0,0,.28);padding:10px 12px}.xcodexRemoteConnectedPanelTitle{display:block;margin:0 0 6px;color:var(--dsw-alias-label-primary);font-size:12px;font-weight:600}.xcodexRemoteClientList{display:flex;flex-direction:column}.xcodexRemoteClientRow{min-height:44px;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid var(--dsw-alias-border-l2)}.xcodexRemoteClientRow:last-child{border-bottom:0}.xcodexRemoteClientRow>span{min-width:0;display:flex;flex-direction:column;gap:2px}.xcodexRemoteClientRow strong{font-size:13px;font-weight:500}.xcodexRemoteClientRow small{color:var(--dsw-alias-label-secondary);font-size:11px}.xcodexRemoteClientOnline{display:inline-flex;align-items:center;gap:6px;color:var(--dsw-alias-state-success-primary)!important}.xcodexRemoteClientOnline::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor}',
      ".xcodexRemoteConnectedCount{height:auto;border-radius:0;background:transparent;box-shadow:none;padding:0 4px;text-decoration:underline;text-decoration-color:color-mix(in srgb,currentColor 45%,transparent);text-underline-offset:3px}.xcodexRemoteConnectedCount.isInteractive:hover{filter:none;text-decoration-color:currentColor}.xcodexRemoteConnectedCount:focus-visible{outline-offset:3px;border-radius:3px}",
      '.xcodexRemoteProgress{display:flex;flex-direction:column;gap:8px;margin:12px 0;padding:12px 14px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-layer-2)}.xcodexRemoteProgressHeader{display:flex;align-items:center;justify-content:space-between;gap:12px}.xcodexRemoteProgressHeader strong{font-size:13px;font-weight:600}.xcodexRemoteProgressHeader span{color:var(--dsw-alias-label-secondary);font-size:12px}.xcodexRemoteProgressBar{height:6px;overflow:hidden;border-radius:999px;background:var(--dsw-alias-bg-layer-3)}.xcodexRemoteProgressBar>span{display:block;width:100%;height:100%;border-radius:inherit;background:var(--dsw-alias-brand-primary);transform-origin:left center;transition:transform .22s ease-out}[dir="rtl"] .xcodexRemoteProgressBar>span{transform-origin:right center}.xcodexRemoteProgress p{margin:0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.45}.xcodexRemoteProgressRoute{font-weight:500}.xcodexRemoteProgressRoute .isActive{color:var(--dsw-alias-state-success-primary);font-weight:700}.xcodexRemoteProgressRouteArrow{color:var(--dsw-alias-label-tertiary)}@media(prefers-reduced-motion:reduce){.xcodexRemoteProgressBar>span{transition:none}}',
      '.xcodexRemoteBrowser{display:flex;flex-direction:column}.xcodexRemoteCrumbs{display:flex;align-items:center;gap:4px;overflow:auto;padding:2px 0 10px}.xcodexRemoteCrumbs>button{flex:0 0 auto;border:0;background:transparent;color:var(--dsw-alias-label-secondary);padding:5px 7px;border-radius:6px;cursor:pointer}.xcodexRemoteCrumbs>button:not(:last-child)::after{content:" /";color:var(--dsw-alias-label-tertiary)}.xcodexRemoteCrumbs>button:disabled{color:var(--dsw-alias-label-primary);font-weight:600}',
      ".xcodexRemotePage.hasSelectedHost>.xcodexRemotePageHeader{flex-shrink:0}.xcodexRemotePage.hasSelectedHost>.xcodexRemotePageBody{min-height:0;overflow:hidden}.xcodexRemotePage.hasSelectedHost .xcodexRemotePageBody>button,.xcodexRemotePage.hasSelectedHost .xcodexRemotePageBody>p{flex-shrink:0}.xcodexRemotePage.hasSelectedHost .xcodexRemoteBrowser{min-height:0;flex:1 1 auto}.xcodexRemoteBrowser>.xcodexRemoteWorkspaceHeading{flex-shrink:0}.xcodexRemoteWorkspaceLists,.xcodexRemoteFolderBrowser{min-height:0;overflow:auto;overscroll-behavior:contain;flex:1 1 auto}",
      ".xcodexRemoteDirectoryList{min-height:72px;display:flex;flex-direction:column;border-top:1px solid var(--dsw-alias-border-l2)}.xcodexRemoteDirectoryList>button{min-height:52px;display:grid;grid-template-columns:auto minmax(0,1fr);column-gap:10px;text-align:left;border:0;border-bottom:1px solid var(--dsw-alias-border-l2);background:transparent;padding:8px 4px;cursor:pointer}.xcodexRemoteDirectoryList>button:hover,.xcodexRemoteDirectoryList>button.isSelected{background:var(--dsw-alias-interactive-bg-hover)}.xcodexRemoteDirectoryList>button.isSelected{color:var(--dsw-alias-label-primary)}.xcodexRemoteDirectoryList>button>span:first-child,.xcodexRemoteDirectoryList>button>.xcodexRemoteWorkspaceIcon{grid-row:1/3}.xcodexRemoteWorkspaceIcon{box-sizing:border-box;width:22px;height:22px;align-self:center;object-fit:contain}.xcodexRemoteWorkspaceIcon.isGpt{border-radius:6px}.xcodexRemoteDirectoryList>button>span:not(:first-child),.xcodexRemoteDirectoryList>button>small{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.xcodexRemoteDirectoryList>button>small{grid-column:2;color:var(--dsw-alias-label-secondary)}.xcodexRemoteDirectoryList>p,.xcodexRemoteHint{margin:12px 0;color:var(--dsw-alias-label-secondary);font-size:13px}",
      ".xcodexRemoteAddWorkspace{box-sizing:border-box;width:40px;height:40px;display:inline-grid;place-items:center;flex:0 0 auto;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);padding:0;cursor:pointer}.xcodexRemoteAddWorkspace:hover:not(:disabled){color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover)}.xcodexRemoteAddWorkspace:disabled{opacity:.5;cursor:default}.xcodexRemoteAddWorkspaceIcon{width:20px;height:20px}.xcodexRemoteCodexWorkspaceGroup{margin-top:16px}.xcodexRemoteWorkspaceSourceHeading{min-height:44px;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 4px 7px}.xcodexRemoteWorkspaceSourceText{min-width:0;display:flex;flex-direction:column;gap:2px}.xcodexRemoteWorkspaceSourceText>strong{font-size:13px}.xcodexRemoteWorkspaceSourceText>small{color:var(--dsw-alias-label-secondary);font-size:11px}.xcodexRemoteCodexWorkspaceList{min-height:0}.xcodexRemoteDirectoryList>.xcodexRemoteWorkspaceMore,.xcodexRemoteCodexWorkspaceGroup>.xcodexRemoteWorkspaceMore{box-sizing:border-box;width:100%;min-height:48px;display:flex;align-items:center;justify-content:center;border:0;border-bottom:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-secondary);padding:8px 4px;text-align:center;font-size:16px;cursor:pointer}.xcodexRemoteWorkspaceMore>span{display:block;line-height:1;transform:translateY(-2px)}.xcodexRemoteWorkspaceMore:hover:not(:disabled){color:var(--dsw-alias-label-primary);background:transparent}.xcodexRemoteWorkspaceMore:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}.xcodexRemoteWorkspaceMore:disabled{opacity:.5;cursor:default}",
      ".xcodexRemotePreviewAction,.xcodexRemotePreviewForm{display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap}.xcodexRemotePreviewForm input{width:90px;color:inherit;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2);padding:6px}.xcodexRemotePreviewForm [role=alert]{max-width:360px;white-space:normal}.xcodexRemoteDevelopmentSettings{width:100%;margin:16px 0}.xcodexRemoteDevelopmentSettings .xcodexRemotePathField{display:flex;flex-direction:column;gap:6px;margin:8px 0}.xcodexRemoteDevelopmentSettings .xcodexRemotePathField>label{color:var(--dsw-alias-label-primary);font-size:13px;font-weight:500;line-height:1.5}.xcodexRemoteDevelopmentSettings .xcodexRemotePortsRow{display:flex;gap:8px;align-items:stretch;width:100%}.xcodexRemoteDevelopmentSettings .xcodexRemotePortsRow>input{box-sizing:border-box;width:100%;flex:1;min-width:0;height:34px;border:.5px solid var(--dsw-alias-border-l4);border-radius:8px;background:var(--dsw-alias-bg-layer-3);color:inherit;padding:0 12px;font:inherit;font-size:13px;line-height:1.5}.xcodexRemoteDevelopmentSettings button{min-height:34px;color:inherit;background:var(--dsw-alias-bg-layer-1);border:.5px solid var(--dsw-alias-border-l2);border-radius:8px;padding:5px 14px;white-space:nowrap;font-size:13px;line-height:1.5}.xcodexRemoteAcpAddForm>label{display:flex;min-width:0;flex-direction:column;gap:5px;color:var(--dsw-alias-label-primary);font-size:13px;font-weight:500;line-height:1.5}.xcodexRemoteAcpAddForm>label>input{box-sizing:border-box;width:100%;height:34px;border:.5px solid var(--dsw-alias-border-l4);border-radius:8px;background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-primary);padding:0 12px;font:inherit;font-size:13px;line-height:1.5}",
      ".xcodexRemoteFolderBrowser{margin-top:14px}.xcodexRemoteFolderBrowser>p,.xcodexRemoteFolderList>p{margin:12px 0;color:var(--dsw-alias-label-secondary);font-size:13px}.xcodexRemoteFolderList{max-height:260px;overflow:auto;border-block:1px solid var(--dsw-alias-border-l2)}.xcodexRemoteFolderList>button{width:100%;min-height:42px;display:flex;align-items:center;gap:9px;border:0;border-bottom:1px solid var(--dsw-alias-border-l2);background:transparent;padding:7px 6px;text-align:left;cursor:pointer}.xcodexRemoteFolderList>button:hover{background:var(--dsw-alias-interactive-bg-hover)}.xcodexRemoteFolderBrowser>small{display:block;margin-top:8px;color:var(--dsw-alias-state-warn-label)}",
      ".xcodexRemotePathField{display:flex;flex-direction:column;gap:6px;margin-top:20px}.xcodexRemotePathField>span{font-size:13px;font-weight:600}.xcodexRemotePathField>input{min-height:40px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-3);color:inherit;padding:0 12px;font:inherit}.xcodexRemotePathField>small{color:var(--dsw-alias-label-secondary)}",
      ".xcodexRemoteOpenBar{flex-shrink:0;display:flex;align-items:center;justify-content:space-between;gap:20px;margin-top:20px;padding:14px 0;background:var(--dsw-alias-bg-layer-1);border-top:1px solid var(--dsw-alias-border-l2)}.xcodexRemoteOpenBar>div{min-width:0;display:flex;flex-direction:column;gap:3px}.xcodexRemoteOpenBar span{color:var(--dsw-alias-label-secondary);font-size:12px}.xcodexRemoteOpenBar strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px}.xcodexRemoteOpenBar>button,.xcodexRemoteEnable>button{min-height:40px;flex:0 0 auto;border:0;border-radius:8px;background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-layer-1);padding:8px 16px;cursor:pointer}.xcodexRemoteOpenBar>button:disabled,.xcodexRemoteEnable>button:disabled{opacity:.5;cursor:default}",
      ".xcodexRemoteEnable{box-sizing:border-box;width:min(440px,100%);max-width:100%;min-height:388px;margin:0 auto;display:flex;flex-direction:column;align-items:stretch;gap:10px}.xcodexRemoteEnable p{margin:0;color:var(--dsw-alias-label-secondary);line-height:1.5}",
      '.xcodexRemoteLoginTabs{width:min(440px,100%);display:flex;border-bottom:1px solid var(--dsw-alias-border-l2)}.xcodexRemoteLoginTabs>button{position:relative;min-height:38px;border:0;background:transparent;color:var(--dsw-alias-label-secondary);padding:6px 14px;font:inherit;font-size:13px;cursor:pointer}.xcodexRemoteLoginTabs>button:hover:not(:disabled){color:var(--dsw-alias-label-primary)}.xcodexRemoteLoginTabs>button.isActive{color:var(--dsw-alias-label-primary);font-weight:600}.xcodexRemoteLoginTabs>button.isActive::after{content:"";position:absolute;right:12px;bottom:-1px;left:12px;height:2px;border-radius:2px 2px 0 0;background:var(--dsw-alias-brand-primary)}.xcodexRemoteLoginTabs>button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px;border-radius:6px}',
      ".xcodexRemoteSettingsServer{width:100%;flex:initial!important;margin:0 0 16px!important}.xcodexRemoteSettingsServer>label{flex:0 0 auto;font-size:13px}.xcodexRemotePairingInstructions,.xcodexRemotePairing .xcodexRemoteError{white-space:pre-line}",
      ".xcodexRemoteLoginServer{display:flex;flex-wrap:nowrap;align-items:center;gap:8px;flex:0 1 680px;min-width:0;margin:0}.xcodexRemoteLoginServer button{font-size:12px}.xcodexRemoteLoginServer input{box-sizing:border-box;flex:1 1 220px;min-width:0;min-height:40px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-3);color:inherit;padding:0 12px;font:inherit}.xcodexRemoteLoginServer button{flex:0 0 auto;min-height:40px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-3);color:inherit;padding:8px 12px;font:inherit;cursor:pointer}",
      ".xcodexRemoteClientLogin{width:min(440px,100%);display:flex;flex-direction:column;gap:8px}.xcodexRemoteClientLogin input{box-sizing:border-box;width:100%;min-height:40px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-3);color:inherit;padding:0 12px;font:inherit}.xcodexRemoteClientLogin button{align-self:flex-start;min-height:40px;border:0;border-radius:8px;background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-layer-1);padding:8px 16px;cursor:pointer}.xcodexRemotePasswordHint{margin:0;text-align:center;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:1.5}",
      ".xcodexRemoteQrLogin{width:min(440px,100%);display:flex;flex-direction:column;align-items:center;gap:8px;padding:6px 0 2px;text-align:center}.xcodexRemoteQrLogin img,.xcodexRemoteQrPlaceholder{box-sizing:border-box;width:200px;height:200px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:#fff;padding:8px}.xcodexRemoteQrOpen{display:flex;flex-direction:column;align-items:center;gap:5px;color:var(--dsw-alias-label-secondary);font-size:12px;text-decoration:none}.xcodexRemoteQrOpen:hover{color:var(--dsw-alias-label-primary);text-decoration:underline}.xcodexRemoteQrOpen:hover img{border-color:var(--dsw-alias-label-dimmed)}.xcodexRemoteQrOpen:focus-visible{border-radius:12px;outline:2px solid var(--dsw-alias-brand-primary);outline-offset:3px}.xcodexRemoteQrPlaceholder{display:flex;align-items:center;justify-content:center;color:var(--dsw-alias-label-secondary)}.xcodexRemoteQrLogin>strong{font-size:14px}.xcodexRemoteQrLogin>p{max-width:48ch;margin:0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.5}.xcodexRemoteServiceAddress{box-sizing:border-box;display:flex;flex-wrap:nowrap;align-items:center;justify-content:center;gap:6px;width:100%;height:44px;min-height:44px;margin:8px 0 0;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:1.5}.xcodexRemoteServiceAddress>span{flex:0 0 auto;white-space:nowrap}.xcodexRemoteServiceAddress>a{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary);text-decoration:none}.xcodexRemoteServiceAddress>a:hover{color:var(--dsw-alias-label-primary);text-decoration:underline}.xcodexRemoteServiceAddressEdit{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;padding:4px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}.xcodexRemoteServiceAddressEdit:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}.xcodexRemoteServiceAddressEdit:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}.xcodexRemoteServiceAddressEdit:disabled{opacity:.5;cursor:default}.xcodexRemoteQrLogin>button,.xcodexRemoteClientLogin>.xcodexRemoteLoginSwitch{min-height:32px;border:0;background:transparent;color:var(--dsw-alias-label-secondary);padding:4px 8px;font:inherit;font-size:12px;cursor:pointer}.xcodexRemoteQrLogin>button:hover,.xcodexRemoteClientLogin>.xcodexRemoteLoginSwitch:hover{color:var(--dsw-alias-label-primary);text-decoration:underline}.xcodexRemoteClientLogin>.xcodexRemoteLoginSwitch{align-self:flex-start;background:transparent;color:var(--dsw-alias-label-secondary);padding-left:0}",
      ".xcodexRemoteLoginHeading{box-sizing:border-box;width:100%;display:flex;align-items:baseline;justify-content:center;overflow:hidden;white-space:nowrap;font-size:14px}.xcodexRemoteLoginHeading>a{display:inline-flex;align-items:baseline;justify-content:center;gap:10px;min-width:0;color:var(--dsw-alias-label-primary);font-size:inherit;font-weight:700;text-decoration:none;border-bottom:1px solid transparent}.xcodexRemoteLoginHeading>a:hover{text-decoration:none;border-bottom-color:currentColor}.xcodexRemoteLoginHeading>a:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px;border-radius:3px}.xcodexRemoteLoginTitle{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.xcodexRemoteLoginHeading>a>span{flex:0 0 auto;color:inherit;font-size:inherit;font-weight:inherit}.xcodexRemoteLoginTabs{box-sizing:border-box;width:100%;flex-wrap:nowrap;overflow-x:auto}.xcodexRemoteLoginTabs>button{min-width:max-content;flex:1 0 auto;display:flex;align-items:center;justify-content:center;padding:6px 10px;white-space:nowrap;text-align:center}.xcodexRemoteLoginTabs>button.isActive::after{right:0;left:0;bottom:0;border-radius:0}.xcodexRemoteClientLogin,.xcodexRemoteQrLogin{box-sizing:border-box;width:100%;height:300px;min-height:300px}.xcodexRemoteClientLogin{align-items:stretch;padding-top:16px}.xcodexRemoteClientLogin>button{align-self:stretch;width:100%}.xcodexRemoteQrLogin{padding-top:12px}",
      '.xcodexRemoteHostControlToggle{display:flex;align-items:center;gap:7px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;white-space:nowrap;cursor:default}.xcodexRemoteHostControlToggle>input{appearance:none;box-sizing:border-box;position:relative;width:32px;height:18px;flex:0 0 auto;margin:0;border:1px solid var(--dsw-alias-label-secondary);border-radius:999px;background:var(--dsw-alias-bg-layer-3);cursor:pointer;box-shadow:inset 0 0 0 1px var(--dsw-alias-border-l2);transition:background .16s ease-out,border-color .16s ease-out,box-shadow .16s ease-out}.xcodexRemoteHostControlToggle>input::after{content:"";position:absolute;top:2px;left:2px;width:12px;height:12px;border-radius:50%;background:var(--dsw-alias-label-secondary);transition:transform .16s ease-out,background .16s ease-out}.xcodexRemoteHostControlToggle>input:checked{border-color:var(--dsw-alias-state-success-primary);background:var(--dsw-alias-state-success-primary);box-shadow:none}.xcodexRemoteHostControlToggle>input:checked::after{transform:translateX(14px);background:var(--dsw-alias-bg-layer-1)}.xcodexRemoteHostControlToggle>input:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}.xcodexRemoteHostControlToggle>input:disabled{opacity:.5;cursor:default}@media(prefers-reduced-motion:reduce){.xcodexRemoteHostControlToggle>input,.xcodexRemoteHostControlToggle>input::after{transition:none}}',
      ".xcodexRemoteAccountFooter{display:flex;align-items:center;justify-content:flex-start;gap:12px;border-top:1px solid var(--dsw-alias-border-l2);padding-top:14px;color:var(--dsw-alias-label-secondary);font-size:12px}.xcodexRemoteAccountSettings{flex:0 0 auto;border:0;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;padding:5px 0;font:inherit;line-height:1.5;white-space:nowrap}.xcodexRemoteAccountSettings:hover{color:var(--dsw-alias-label-primary);text-decoration:underline}.xcodexRemoteAccountExit{flex:0 0 auto;margin-left:auto;border:0;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;padding:5px 0;font-size:12px;line-height:1.5;white-space:nowrap}.xcodexRemoteAccountExit:hover:not(:disabled){color:var(--dsw-alias-label-primary);text-decoration:underline}.xcodexRemoteAccountExit:disabled{opacity:.5;cursor:default;text-decoration:none}",
      ".xcodexRemoteLocalLink{align-self:flex-start;border:0;background:transparent;color:var(--dsw-alias-label-secondary);padding:4px 0;cursor:pointer}.xcodexRemoteLocalLink:hover{color:var(--dsw-alias-label-primary)}",
      "@keyframes xcodexRemotePageIn{from{opacity:0;transform:translateY(6px) scale(.99)}to{opacity:1;transform:none}}@media(prefers-reduced-motion:reduce){.xcodexRemotePage{animation:none}}@media(max-width:620px){.xcodexRemoteBackdrop{padding:12px}.xcodexRemotePage{max-height:calc(100vh - 24px)}.xcodexRemotePageHeader{gap:8px;padding:12px 16px}.xcodexRemotePage.hasSelectedHost .xcodexRemotePageBack{max-width:112px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.xcodexRemoteSectionHeading{align-items:flex-start;flex-direction:column;gap:8px}.xcodexRemoteWorkspaceHeading{align-items:center;flex-direction:row}.xcodexRemoteSectionActions{width:100%;justify-content:space-between}.xcodexRemotePageBody{padding:20px 16px}.xcodexRemoteOpenBar{align-items:flex-end}.xcodexRemoteOpenBar>button{min-height:48px}}",
      ".xcodexRemoteBackdrop{position:fixed;inset:0;z-index:1000;background:var(--dsw-alias-bg-mask-3);display:grid;place-items:center;padding:20px;-webkit-app-region:no-drag}",
      ".xcodexRemoteDialog{width:min(460px,100%);max-height:80vh;overflow:auto;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l2);border-radius:14px;padding:18px;display:grid;gap:12px;box-shadow:var(--dsw-shadow-lv2)}",
      ".xcodexRemoteDialog button,.xcodexRemoteDialog input{font:inherit;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:9px 10px;background:transparent;color:inherit}",
      ".xcodexRemoteDialog button:not(:disabled){cursor:pointer}.xcodexRemoteDialog button:disabled{opacity:.5}",
      ".xcodexRemoteHeader{display:flex;align-items:center;justify-content:space-between}.xcodexRemoteHeader button{border:0;font-size:22px;padding:0 6px}",
      ".xcodexRemoteDevices{display:grid;gap:8px}.xcodexRemoteDevices p{margin:4px 0;color:var(--dsw-alias-label-secondary)}",
      ".xcodexRemoteError{margin:0;color:var(--dsw-alias-state-error-primary)}",
      ".xcodexRemoteHostAccount{display:grid;gap:8px;border-top:1px solid var(--dsw-alias-border-l3);padding-top:12px}.xcodexRemoteHostAccount p{margin:0;color:var(--dsw-alias-label-secondary);font-size:13px}",
      ".xcodexRemoteLogin{display:grid;grid-template-columns:1fr 1fr;gap:8px}.xcodexRemoteLogin button{grid-column:1/-1}",
      // The plugin manager already supplies DSH's detail page chrome and
      // spacing for `view: page`. Keep the legacy card only for older hosts;
      // current DSH must not get a second, old-style card inside that page.
      ".xcodexRemotePluginCard{list-style:none;border:.5px solid var(--dsw-alias-border-l4);background:var(--dsw-alias-bg-layer-3);border-radius:var(--dsw-radius-xl,16px);transition:border-color .16s,background .16s}",
      ".xcodexRemoteDetailSettingsAction{appearance:none;display:inline-flex;align-items:center;gap:6px;font:inherit;font-size:13px;line-height:1.4;color:inherit;cursor:pointer;background:transparent;border:.5px solid var(--dsw-alias-border-l4);border-radius:8px;padding:5px 10px;transition:border-color .16s,background .16s}.xcodexRemoteDetailSettingsAction:hover{border-color:var(--dsw-alias-label-dimmed);background:var(--dsw-alias-bg-layer-2)}.xcodexRemoteDetailSettingsAction:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}",
      ".xcodexRemotePluginModern{box-sizing:border-box;width:100%;max-width:none;box-shadow:none;border:0;background:transparent;border-radius:0}.xcodexRemotePluginModern>.xcodexRemotePluginCardHeader{display:none}.xcodexRemotePluginModern>.xcodexRemotePluginCardBody{border-top:0;margin:0;padding:0}",
      ".xcodexRemotePluginCard:hover{border-color:var(--dsw-alias-label-dimmed)}.xcodexRemotePluginCard.isOpen{background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-label-dimmed)}",
      ".xcodexRemotePluginCard.xcodexRemotePluginModern:hover,.xcodexRemotePluginCard.xcodexRemotePluginModern.isOpen{border-color:transparent;background:transparent}",
      ".xcodexRemotePluginCardHeader{display:flex;align-items:center}.xcodexRemotePluginCardToggle{appearance:none;width:100%;min-width:0;font:inherit;color:inherit;text-align:left;cursor:pointer;background:transparent;border:0;border-radius:12px;display:flex;align-items:center;gap:12px;padding:14px 16px}.xcodexRemotePluginCardToggle:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}",
      ".xcodexRemotePluginCardHeading{display:flex;flex-direction:column;gap:4px;min-width:0;flex:1}.xcodexRemotePluginCardHeading>strong{color:var(--dsw-alias-label-primary);font-size:15px;font-weight:600;line-height:1.4}.xcodexRemotePluginCardHeading>span{color:var(--dsw-alias-label-tertiary);font-size:13px;line-height:1.5}.xcodexRemotePluginCardStatus{white-space:nowrap;background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-secondary);border-radius:999px;padding:1px 8px;font-size:11px;font-weight:500;line-height:17px}.xcodexRemotePluginCardStatus.isOnline{color:var(--dsw-alias-state-success-primary)}.xcodexRemotePluginCardStatus.isReconnecting{color:var(--dsw-alias-state-warn-label)}.xcodexRemotePluginCardStatus.isOffline{color:var(--dsw-alias-state-error-primary)}.xcodexRemotePluginCardChevron{color:var(--dsw-alias-label-tertiary);font-size:18px;line-height:14px;transition:transform .16s}.xcodexRemotePluginCard.isOpen .xcodexRemotePluginCardChevron{transform:rotate(180deg)}",
      ".xcodexRemotePluginCardBody{border-top:1px solid var(--dsw-alias-border-l2);margin:0 16px;padding-bottom:8px}.xcodexRemoteSettings{display:flex;flex-direction:column;max-width:none}.xcodexRemoteSettingsTop{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;padding:0 0 12px}.xcodexRemoteSettingsState{margin:0;color:var(--dsw-alias-label-tertiary);font-size:13px;line-height:1.5}",
      ".xcodexRemotePluginModern .xcodexRemoteField input{border:.5px solid var(--dsw-alias-border-l4);border-radius:var(--dsw-radius-md,8px);height:40px}.xcodexRemotePluginModern .xcodexRemoteSettingsFooter button{border-radius:var(--dsw-radius-md,8px);min-height:32px}",
      ".xcodexRemoteSettingsSignIn{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-top:4px;padding:16px 0 12px;border-top:1px solid var(--dsw-alias-border-l2)}.xcodexRemoteSettingsSignIn p{max-width:70ch}.xcodexRemoteSettingsSignIn button{flex-shrink:0}",
      ".xcodexRemoteInlineSignIn{box-sizing:border-box;width:100%;margin-top:4px;padding-top:12px;padding-bottom:12px;border-top:1px solid var(--dsw-alias-border-l2)}.xcodexRemoteInlineSignIn .xcodexRemoteClientLogin,.xcodexRemoteInlineSignIn .xcodexRemoteQrLogin{height:auto;min-height:0;padding-bottom:8px}",
      ".xcodexRemoteHostIdentity{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;padding:12px 0;border-top:1px solid var(--dsw-alias-border-l2);border-bottom:1px solid var(--dsw-alias-border-l2)}.xcodexRemoteHostIdentity>div{min-width:0;display:flex;flex-direction:column;gap:3px}.xcodexRemoteHostIdentity span{color:var(--dsw-alias-label-tertiary);font-size:12px}.xcodexRemoteHostIdentity strong,.xcodexRemoteHostIdentity code{min-width:0;overflow-wrap:anywhere;color:var(--dsw-alias-label-primary);font-size:13px;font-weight:500}.xcodexRemoteHostIdentity code{font-family:var(--dsw-font-mono,ui-monospace,SFMono-Regular,Menlo,monospace);font-weight:400}",
      ".xcodexRemoteField{display:flex;flex-direction:column;gap:6px;padding:12px 0}.xcodexRemoteField+.xcodexRemoteField{border-top:1px solid var(--dsw-alias-border-l2)}.xcodexRemoteField label{color:var(--dsw-alias-label-primary);font-size:13px;font-weight:500;line-height:1.5}.xcodexRemoteField input{border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-3);height:34px;font:inherit;color:var(--dsw-alias-label-primary);border-radius:8px;padding:0 12px;font-size:13px;line-height:1.5}.xcodexRemoteField input:focus-visible{border-color:var(--dsw-alias-brand-primary);outline:none}.xcodexRemoteField input:disabled{color:var(--dsw-alias-label-tertiary);cursor:default}.xcodexRemoteFieldValue{min-width:0;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:1.5;overflow-wrap:anywhere}.xcodexRemoteField p{color:var(--dsw-alias-label-tertiary);margin:0;font-size:12px;line-height:1.5}",
      ".xcodexRemotePairing{padding:16px 0;border-bottom:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-primary)}.xcodexRemotePairing h3{font-size:14px;margin:0 0 8px}.xcodexRemotePairing p{font-size:13px;line-height:1.5;margin:8px 0}.xcodexRemotePairingQr{box-sizing:border-box;display:block;width:min(200px,100%);height:auto;margin:12px auto;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;padding:8px;background:#fff}.xcodexRemotePairingIdentity code{overflow-wrap:anywhere;font-size:12px}.xcodexRemotePairing label{display:grid;gap:8px}.xcodexRemotePairing input{width:100%;max-width:240px;box-sizing:border-box;padding:10px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:20px;letter-spacing:.15em}.xcodexRemotePairing input:focus-visible,.xcodexRemotePairing button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}.xcodexRemotePairingActions{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}",
      ".xcodexRemoteServiceAddress:has(form){height:auto;flex-wrap:wrap;justify-content:flex-start;row-gap:6px}.xcodexRemoteServiceAddress:has(form)>span{width:100%;text-align:left}.xcodexRemoteServiceAddress .xcodexRemoteLoginServer{box-sizing:border-box;width:100%;flex:1 0 100%;display:flex;flex-wrap:wrap;gap:6px}.xcodexRemoteServiceAddress .xcodexRemoteLoginServer>input,.xcodexRemoteServiceAddress .xcodexRemoteLoginServer>button{box-sizing:border-box;height:36px;min-height:36px;font-size:13px;line-height:normal;border-radius:8px;padding:0 10px}.xcodexRemoteServiceAddress .xcodexRemoteLoginServer>input{flex:1 1 180px;width:0;min-width:180px}.xcodexRemoteServiceAddress .xcodexRemoteLoginServer>button{flex:0 1 auto}",
      ".xcodexRemotePairing .xcodexRemotePairingCountdown{text-align:center;font-size:12px;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary);margin:4px 0}",
      ".xcodexRemoteLoginContent{box-sizing:border-box;height:auto;min-height:320px;overflow:visible;overflow-anchor:none;padding-top:12px}.xcodexRemoteLoginContent>.xcodexRemoteClientLogin,.xcodexRemoteLoginContent>.xcodexRemoteQrLogin{height:auto;min-height:0;padding-top:4px}.xcodexRemoteLoginContent .xcodexRemoteQrPlaceholder,.xcodexRemoteLoginContent .xcodexRemoteInlineSignInQrState{box-sizing:border-box;height:228px;min-height:228px;display:flex;flex-direction:column;align-items:center;justify-content:center}.xcodexRemoteLoginContent .xcodexRemoteQrOpen{box-sizing:border-box;min-height:228px}.xcodexRemoteInlineSignIn .xcodexRemoteLoginContent>.xcodexRemoteClientLogin,.xcodexRemoteInlineSignIn .xcodexRemoteLoginContent>.xcodexRemoteQrLogin{padding-top:4px}.xcodexRemoteLoginContent .xcodexRemotePairing,.xcodexRemoteInlineSignIn .xcodexRemoteLoginContent .xcodexRemotePairing{padding:4px 0}.xcodexRemoteLoginContent .xcodexRemotePairing .xcodexRemotePairingInstructions,.xcodexRemoteLoginContent .xcodexRemotePairing .xcodexRemotePairingPolicy{margin:0 0 8px}.xcodexRemoteLoginContent .xcodexRemotePairingQr{margin:8px auto}",
      ".xcodexRemoteInlineSignIn>.xcodexRemoteServiceAddress{justify-content:center;margin:8px 0 0;font-size:12px;height:36px;min-height:36px}.xcodexRemoteInlineSignIn>.xcodexRemoteServiceAddress:has(form){height:auto;min-height:0;margin-bottom:24px;position:relative;z-index:1;background:var(--dsw-alias-bg-base,var(--dsw-alias-bg-layer-1))}.xcodexRemotePanelPairing{width:100%;min-width:0}.xcodexRemotePanelPairing .xcodexRemoteSave{background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-layer-1);border:0}.xcodexRemotePanelPairing .xcodexRemotePairing{border-bottom:0}.xcodexRemotePanelPairing .xcodexRemotePairingPolicy{color:var(--dsw-alias-label-secondary);font-size:12px}",
      ".xcodexRemoteInlineSignIn .xcodexRemoteClientLogin{max-width:440px}.xcodexRemoteInlineSignIn .xcodexRemoteClientLogin>input,.xcodexRemoteInlineSignIn .xcodexRemoteClientLogin>button{height:36px;min-height:36px;font-size:13px}.xcodexRemoteInlineSignIn{width:min(440px,100%);max-width:100%;margin:0 auto 48px;padding-top:0;border-top:0}.xcodexRemoteInlineSignIn .xcodexRemoteSettingsServer{display:flex;align-items:center;gap:8px;width:100%;margin:0 0 20px!important}.xcodexRemoteInlineSignIn .xcodexRemoteSettingsServer>label{font-size:12px;color:var(--dsw-alias-label-secondary);white-space:nowrap}.xcodexRemoteInlineSignIn .xcodexRemoteSettingsServer>input{height:34px;min-height:34px;font-size:13px;padding:0 10px;background:transparent;border-radius:6px}.xcodexRemoteInlineSignIn .xcodexRemoteSettingsServer>button{height:34px;min-height:34px;padding:0 12px;font-size:12px;border-radius:6px;background:transparent}.xcodexRemoteInlineSignIn .xcodexRemoteLoginTabs{width:100%;justify-content:stretch;gap:0}.xcodexRemoteInlineSignIn .xcodexRemoteLoginTabs>button{flex:1 0 0;min-width:max-content;min-height:38px;padding:6px 10px;font-size:13px}.xcodexRemoteInlineSignIn .xcodexRemotePairing{padding:20px 0 8px;border-bottom:0}.xcodexRemoteInlineSignIn .xcodexRemotePairing h3{margin:0 0 12px;font-size:14px}.xcodexRemoteInlineSignIn .xcodexRemotePairingInstructions{font-size:13px;line-height:1.8;margin:0 0 12px}.xcodexRemoteInlineSignIn .xcodexRemotePairingPolicy{font-size:12px;color:var(--dsw-alias-label-secondary);margin:0 0 20px}.xcodexRemoteInlineSignIn .xcodexRemotePairingActions{margin:16px 0 0}.xcodexRemoteInlineSignIn .xcodexRemotePairingActions>button{width:100%;min-height:36px;padding:8px 14px;font-size:13px;border-radius:8px}.xcodexRemoteInlineSignIn .xcodexRemotePairing .xcodexRemoteError{font-size:12px;line-height:1.7}",
      ".xcodexRemoteLoginContent .xcodexRemotePairingQr{margin:4px auto}.xcodexRemotePairingActions:empty{display:none}.xcodexRemotePairingQrActions{display:flex;align-items:center;justify-content:center;gap:16px;min-height:48px}.xcodexRemotePairingQrActions>.xcodexRemotePairingCountdown{font-size:18px;line-height:1.4}.xcodexRemotePairingQrActions>button{min-height:44px;padding:8px 18px;font-size:15px}.xcodexRemoteLoginContent .xcodexRemotePairing .xcodexRemotePairingInstructions{font-size:15px;line-height:1.6}.xcodexRemotePairingInstructionPrimary{font-size:18px}.xcodexRemotePairingInstructionSecondary{font-size:15px}.xcodexRemoteLoginContent .xcodexRemotePairing .xcodexRemotePairingInstructions,.xcodexRemoteLoginContent .xcodexRemotePairing .xcodexRemotePairingPolicy{margin-bottom:4px}",
      ".xcodexRemotePairingHeading{display:flex;align-items:baseline;flex-wrap:wrap;gap:6px 12px;margin-bottom:12px}.xcodexRemotePairingHeading>.xcodexRemotePairingInstructions{margin:0!important}.xcodexRemotePairingHeading>.xcodexRemotePairingCountdown{white-space:nowrap}.xcodexRemotePairing .xcodexRemotePairingIdentity{margin:12px 0 20px}.xcodexRemotePairingIdentity>strong{display:inline-block;margin-bottom:4px}.xcodexRemotePairingIdentity code{display:inline-block;font-size:11px;line-height:1.6;color:var(--dsw-alias-label-secondary)}.xcodexRemotePairingCodeForm{display:grid;gap:12px;margin-top:20px}.xcodexRemotePairingCodeForm>label{font-size:13px;gap:8px}.xcodexRemotePairingCodeForm input{height:44px;padding:8px 12px;font-size:20px}.xcodexRemotePairing .xcodexRemotePairingCodeWarning{margin:0;font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary)}.xcodexRemotePairingCodeActions{display:flex;gap:8px;flex-wrap:wrap}.xcodexRemotePairingCodeActions>button{min-height:36px;font-size:13px}",
      '.xcodexRemoteAuthorizationSetting{border-top:1px solid var(--dsw-alias-border-l2);display:flex;align-items:center;justify-content:space-between;gap:20px;padding:12px 0}.xcodexRemoteAuthorizationSetting>div{min-width:0}.xcodexRemoteAuthorizationSetting strong{font-size:13px;font-weight:500}.xcodexRemoteAuthorizationSetting p{margin:3px 0 0;color:var(--dsw-alias-label-tertiary);font-size:12px}.xcodexRemoteAuthorizationSetting>input{appearance:none;position:relative;width:38px;height:22px;flex:0 0 auto;margin:0;border:1px solid var(--dsw-alias-label-secondary);border-radius:999px;background:var(--dsw-alias-bg-layer-3);cursor:pointer;box-shadow:inset 0 0 0 1px var(--dsw-alias-border-l2);transition:background .16s ease-out,border-color .16s ease-out,box-shadow .16s ease-out}.xcodexRemoteAuthorizationSetting>input::after{content:"";position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:var(--dsw-alias-label-secondary);transition:transform .16s ease-out,background .16s ease-out}.xcodexRemoteAuthorizationSetting>input:checked{border-color:var(--dsw-alias-state-success-primary);background:var(--dsw-alias-state-success-primary);box-shadow:none}.xcodexRemoteAuthorizationSetting>input:checked::after{transform:translateX(16px);background:var(--dsw-alias-bg-layer-1)}.xcodexRemoteAuthorizationSetting>input:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}.xcodexRemoteAuthorizationSetting>input:disabled{opacity:.5;cursor:default}@media(prefers-reduced-motion:reduce){.xcodexRemoteAuthorizationSetting>input,.xcodexRemoteAuthorizationSetting>input::after{transition:none}}',
      ".xcodexRemoteAssociation{min-width:0;flex:1;display:grid;grid-template-columns:minmax(0,auto) minmax(0,1fr);align-items:baseline;column-gap:12px;row-gap:4px}.xcodexRemoteAssociation>span{grid-column:1/-1;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:1.5}.xcodexRemoteAssociation strong{grid-column:1;min-width:0;color:var(--dsw-alias-label-primary);font-size:14px;font-weight:500;line-height:1.5;overflow-wrap:anywhere}.xcodexRemoteAssociation p{grid-column:2;color:var(--dsw-alias-label-tertiary);margin:0;font-size:12px;line-height:1.5}",
      ".xcodexRemoteConnection{border-top:1px solid var(--dsw-alias-border-l2);display:flex;align-items:center;justify-content:space-between;gap:16px;padding:12px 0}.xcodexRemoteConnectionSummary{min-width:0;display:flex;flex-direction:column;gap:4px}.xcodexRemoteConnectionSummary>span{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:1.5}.xcodexRemoteConnectionSummary strong{display:flex;align-items:center;gap:7px;color:var(--dsw-alias-label-primary);font-size:14px;font-weight:500;line-height:1.5}.xcodexRemoteConnectionSummary p,.xcodexRemoteConnectionIssue{color:var(--dsw-alias-label-tertiary);margin:0;font-size:12px;line-height:1.5}.xcodexRemoteConnectionDot{width:8px;height:8px;flex:0 0 auto;border-radius:999px;background:var(--dsw-alias-label-tertiary)}.xcodexRemoteConnectionDot.isOnline{background:var(--dsw-alias-state-success-primary)}.xcodexRemoteConnectionDot.isReconnecting{background:var(--dsw-alias-state-warn-primary)}.xcodexRemoteConnectionDot.isOffline{background:var(--dsw-alias-state-error-primary)}.xcodexRemoteConnectionIssue{color:var(--dsw-alias-state-error-primary);padding:0 0 12px}.xcodexRemoteReconnect{appearance:none;flex:0 0 auto;font:inherit;cursor:pointer;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);min-height:34px;padding:5px 14px;font-size:13px;line-height:1.5}.xcodexRemoteReconnect:hover:not(:disabled){color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-label-dimmed);background:var(--dsw-alias-interactive-bg-hover)}.xcodexRemoteReconnect:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}.xcodexRemoteReconnect:disabled{opacity:.4;cursor:default}",
      ".xcodexRemoteSettingsFooter{border-top:1px solid var(--dsw-alias-border-l2);display:flex;justify-content:flex-end;align-items:center;gap:8px;padding:12px 0 4px}.xcodexRemoteSettingsFooter .xcodexRemoteError,.xcodexRemoteNotice{min-width:0;flex:1;margin:0;font-size:12px;line-height:1.5}.xcodexRemoteNotice{color:var(--dsw-alias-label-tertiary)}.xcodexRemoteDiscard,.xcodexRemoteSave{appearance:none;font:inherit;cursor:pointer;border:1px solid transparent;border-radius:8px;padding:5px 14px;font-size:13px;line-height:1.5}.xcodexRemoteDiscard{border-color:var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary);background:transparent}.xcodexRemoteDiscard:hover:not(:disabled){color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-label-dimmed)}.xcodexRemoteSave{background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-layer-3)}.xcodexRemoteDiscard:disabled,.xcodexRemoteSave:disabled{opacity:.4;cursor:default}.xcodexRemoteDiscard:focus-visible,.xcodexRemoteSave:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}",
      "@media(max-width:620px){.xcodexRemotePluginCardStatus{display:none}.xcodexRemoteSettingsTop{gap:10px}.xcodexRemoteConnection{align-items:flex-start}.xcodexRemoteReconnect{min-height:40px}.xcodexRemotePortsRow{flex-direction:column}.xcodexRemoteAcpAddForm{grid-template-columns:1fr}.xcodexRemoteAcpAddForm button{min-height:40px}}",
      `
    .xcodexRemotePluginCard.xagentAccountPanel {
      width:100%; padding:0; color:var(--dsw-alias-label-primary); overflow-wrap:anywhere;
    }
    .xaAccountLine,.xagentAccountFacts div,.xaLoginActions,.xaResources {
      display:flex; flex-wrap:wrap; gap:10px 18px; align-items:center;
    }
    .xaAccountLine>span,.xagentAccountFacts dt { flex:0 0 112px; color:var(--dsw-alias-label-secondary); }
    .xaAccountLine>strong { font-weight:500; min-width:0; }
    .xaAccountLine>button { margin-inline-start:auto; }
    .xagentAccountFacts { margin:10px 0 24px; }
    .xagentAccountFacts div { padding:9px 0; }
    .xagentAccountFacts dd { min-width:0; margin:0; }
    .xaResources { padding:20px 0; border-top:1px solid var(--dsw-alias-border-l2); }
    .xaResources a,.xaLoginActions a { color:inherit; text-decoration:none; font-size:13px; }
    .xaResources a:hover,.xaLoginActions a:hover { text-decoration:underline; }
    .xcodexRemoteBrowserLogin { display:grid; gap:12px; justify-items:start; min-width:0; }
    .xaAccountLine button,.xcodexRemoteBrowserLogin button,.xcodexRemoteDeviceManagement button {
      font:inherit; font-size:13px; cursor:pointer; background:transparent; color:inherit;
      padding:7px 12px; border:1px solid var(--dsw-alias-border-l2); border-radius:7px;
    }
    .xcodexRemoteBrowserLogin summary { cursor:pointer; color:var(--dsw-alias-label-secondary); font-size:12px; }
    .xcodexRemoteBrowserLogin details button { margin:8px 8px 0 0; }
    .xcodexRemoteBrowserLogin button:disabled,.xcodexRemoteDeviceManagement button:disabled { opacity:.55; cursor:default; }
    .xcodexRemoteDeviceManagement { container-type:inline-size; margin:26px 0; padding-top:20px; border-top:1px solid var(--dsw-alias-border-l2); }
    .xcodexRemoteDeviceManagement h3,.xcodexRemoteDeviceRow,.xcodexRemoteDeviceActions,.xaDeviceStatus {
      display:flex; align-items:center; gap:10px;
    }
    .xcodexRemoteDeviceManagement h3 { justify-content:space-between; font-size:15px; margin:0 0 10px; }
    .xcodexRemoteDeviceList { list-style:none; padding:0; margin:0; }
    .xcodexRemoteDeviceRow { padding:11px 0; font-size:14px; border-bottom:1px solid var(--dsw-alias-border-l2); }
    .xcodexRemoteDeviceIdentity { flex:1; min-width:0; display:grid; align-items:center; gap:6px 12px;
      grid-template-columns:22px minmax(0,1.4fr) minmax(72px,.6fr) minmax(0,1fr); overflow-wrap:anywhere; }
    .xcodexRemoteDeviceIdentity strong { font-weight:500; }
    .xcodexRemoteDeviceIdentity small,.xcodexRemoteDeviceEmpty { color:var(--dsw-alias-label-secondary); font-size:12px; }
    .xaDeviceStatus { gap:6px; font-size:13px; }
    .xcodexRemoteDeviceDot { width:7px; height:7px; border-radius:50%; background:var(--dsw-alias-label-tertiary,GrayText); }
    .xcodexRemoteDeviceDot.isOnline { background:var(--dsw-alias-state-success-primary,green); }
    .xcodexRemoteDeviceActions { position:relative; justify-content:flex-end; min-width:134px; gap:4px; }
    .xcodexRemoteDeviceManagement button { border:0; padding:6px 9px; background:transparent; }
    .xcodexRemoteDeviceManagement button:hover:enabled,.xaAccountLine button:hover:enabled { background:var(--dsw-alias-interactive-bg-hover); }
    .xaDeviceMenu { position:absolute; inset-inline-end:0; bottom:100%; z-index:3; padding:5px; min-width:128px;
      display:grid; background:var(--dsw-alias-bg-layer-3,Canvas); border:1px solid var(--dsw-alias-border-l2);
      border-radius:9px; box-shadow:0 4px 18px #0002; }
    .xaDeviceMenu button { text-align:start; }
    .xaDeviceMenu .isDanger { color:var(--dsw-alias-state-error-primary,#d44); }
    @container(max-width:660px) {
      .xcodexRemoteDeviceIdentity { grid-template-columns:22px minmax(0,1fr); }
      .xcodexRemoteDeviceIdentity>:nth-child(n+3) { grid-column:2; }
      .xcodexRemoteDeviceActions { min-width:0; flex-wrap:wrap; }
    }
    .xcodexRemotePage .xcodexRemoteHostList { border: 1px solid var(--dsw-alias-border-l2); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); }
    .xcodexRemoteHostList > button { padding-inline: 14px; }
    .xcodexRemoteHostList > button:last-child { border-bottom: 0; }
    .xcodexRemotePageTitleRow > strong { font-size: 19px; letter-spacing: -.025em; }
    .xcodexRemoteBrowserLogin :focus-visible, .xagentAccountPanel button:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
`,
      panelStyle
    ].join(""), document.head.append(style), () => style.remove();
  }
  function installTerminalAvailabilityNotice(feed, t) {
    let latest, notice, update = () => {
      let terminal = document.querySelector("[data-sidebar-terminal]"), unavailable = latest?.mode === "remote" && latest.remoteFeatures?.terminal !== !0;
      if (!terminal || !unavailable) {
        notice?.remove(), notice = void 0;
        return;
      }
      notice !== void 0 && notice.isConnected || (notice = document.createElement("div"), notice.className = "xcodexRemoteTerminalUnavailable", notice.setAttribute("role", "alert"), notice.textContent = t("terminalRemoteUnavailable"), terminal.prepend(notice));
    }, unsubscribe = feed.subscribe((status) => {
      latest = status, update();
    }), observer = new MutationObserver(update);
    return observer.observe(document.body, { childList: !0, subtree: !0 }), update(), () => {
      unsubscribe(), observer.disconnect(), notice?.remove();
    };
  }

  // packages/plugin/src/client/workspaces.ts
  var import_qrcode3 = __toESM(require_browser(), 1);
  function createRemoteWorkspaceAction(React, portal) {
    let BrowserLogin = createBrowserLogin(React), ServerNotice = createServerNotice(React), DeviceManagement = createDeviceManagement(React), HostPairingPanel = createHostPairingPanel(React), RemoteProgressView = createRemoteProgressView(React);
    function RemoteAccountEntry(props) {
      let [container, setContainer] = React.useState(null), { portal: portal2 } = props;
      if (React.useEffect(() => {
        if (portal2 === void 0) return;
        let attempt = 0, timer, host, observer, attach = () => {
          let row = document.querySelector('[class*="settingsArea"] [class*="triggerRow"]');
          if (row === null) {
            attempt < 40 && (attempt += 1, timer = window.setTimeout(attach, 50));
            return;
          }
          host = document.createElement("span"), observer = new MutationObserver(() => {
            host !== void 0 && !host.isConnected && row.append(host);
          }), observer.observe(row, { childList: !0 }), row.append(host), setContainer(host);
        };
        return attach(), () => {
          timer !== void 0 && window.clearTimeout(timer), observer?.disconnect(), host?.remove();
        };
      }, [portal2]), typeof portal2 != "function" || container === null) return props.fallback;
      try {
        return portal2(props.children, container);
      } catch {
        return props.fallback;
      }
    }
    function RemoteWorkspaceAction(props) {
      let { t } = props, connectionErrorMessageFor = (reason2, translate) => {
        if (typeof reason2 == "object" && reason2 !== null && "code" in reason2) {
          let code = reason2.code;
          if (typeof code == "string") return connectionErrorMessage(code, translate);
        }
        return messageOf(reason2, translate);
      }, [open, setOpen] = React.useState(!1), [status, setStatus] = React.useState(void 0), [devices, setDevices] = React.useState([]), [discoveryUnavailable, setDiscoveryUnavailable] = React.useState(!1), [selectedHost, setSelectedHost] = React.useState(void 0), [connectingHost, setConnectingHost] = React.useState(void 0), [workspaces, setWorkspaces] = React.useState([]), [codexWorkspaces, setCodexWorkspaces] = React.useState([]), [cursorWorkspaces, setCursorWorkspaces] = React.useState([]), [antigravityWorkspaces, setAntigravityWorkspaces] = React.useState([]), [piWorkspaces, setPiWorkspaces] = React.useState([]), [opencodeWorkspaces, setOpencodeWorkspaces] = React.useState([]), [claudeWorkspaces, setClaudeWorkspaces] = React.useState([]), [hermesWorkspaces, setHermesWorkspaces] = React.useState([]), [workspaceBackend, setWorkspaceBackend] = React.useState("harness"), [codexWorkspaceId, setCodexWorkspaceId] = React.useState(void 0), [cursorWorkspaceId, setCursorWorkspaceId] = React.useState(void 0), [antigravityWorkspaceId, setAntigravityWorkspaceId] = React.useState(void 0), [piWorkspaceId, setPiWorkspaceId] = React.useState(void 0), [opencodeWorkspaceId, setOpencodeWorkspaceId] = React.useState(void 0), [claudeWorkspaceId, setClaudeWorkspaceId] = React.useState(void 0), [hermesWorkspaceId, setHermesWorkspaceId] = React.useState(void 0), [directory, setDirectory] = React.useState(void 0), [path, setPath] = React.useState(""), [addingWorkspace, setAddingWorkspace] = React.useState(!1), [showAllWorkspaces, setShowAllWorkspaces] = React.useState(!1), [showAllCodexWorkspaces, setShowAllCodexWorkspaces] = React.useState(!1), [devicesOpen, setDevicesOpen] = React.useState(!1), [showAllCursorWorkspaces, setShowAllCursorWorkspaces] = React.useState(!1), [showAllAntigravityWorkspaces, setShowAllAntigravityWorkspaces] = React.useState(!1), [showAllPiWorkspaces, setShowAllPiWorkspaces] = React.useState(!1), [showAllOpencodeWorkspaces, setShowAllOpencodeWorkspaces] = React.useState(!1), [showAllClaudeWorkspaces, setShowAllClaudeWorkspaces] = React.useState(!1), [showAllHermesWorkspaces, setShowAllHermesWorkspaces] = React.useState(!1), workspaceListId = "xcodex-remote-workspace-list", codexWorkspaceHeadingId = "xcodex-remote-codex-workspace-heading", codexWorkspaceListId = "xcodex-remote-codex-workspace-list", cursorWorkspaceHeadingId = "xcodex-remote-cursor-workspace-heading", cursorWorkspaceListId = "xcodex-remote-cursor-workspace-list", antigravityWorkspaceHeadingId = "xcodex-remote-antigravity-workspace-heading", piWorkspaceHeadingId = "xcodex-remote-pi-workspace-heading", opencodeWorkspaceHeadingId = "xcodex-remote-opencode-workspace-heading", claudeWorkspaceHeadingId = "xcodex-remote-claude-workspace-heading", hermesWorkspaceHeadingId = "xcodex-remote-hermes-workspace-heading", antigravityWorkspaceListId = "xcodex-remote-antigravity-workspace-list", piWorkspaceListId = "xcodex-remote-pi-workspace-list", opencodeWorkspaceListId = "xcodex-remote-opencode-workspace-list", claudeWorkspaceListId = "xcodex-remote-claude-workspace-list", hermesWorkspaceListId = "xcodex-remote-hermes-workspace-list", [busy, setBusy] = React.useState(!1), [selfUpdateBusy, setSelfUpdateBusy] = React.useState(!1), [needsAuthorization, setNeedsAuthorization] = React.useState(void 0), [email, setEmail] = React.useState(""), [password, setPassword] = React.useState(""), [loginServerUrl, setLoginServerUrl] = React.useState("https://agent.xcodex.vip"), [editingServer, setEditingServer] = React.useState(!1), [savingServer, setSavingServer] = React.useState(!1), serverDirty = loginServerUrl.trim() !== (status?.serverUrl ?? ""), [loginMethod, setLoginMethod] = React.useState("password"), loginMethodManuallySelected = React.useRef(!1), [oauthProviders, setOAuthProviders] = React.useState([]), [providersLoading, setProvidersLoading] = React.useState(!1), [providersFailed, setProvidersFailed] = React.useState(!1), [pairingServerUrl, setPairingServerUrl] = React.useState(void 0), pairingAvailable = pairingServerUrl !== void 0 && pairingServerUrl === status?.serverUrl, [providerReload, setProviderReload] = React.useState(0), providerRequestRun = React.useRef(0), [qrSession, setQrSession] = React.useState(void 0), [qrImage, setQrImage] = React.useState(void 0), [qrExpired, setQrExpired] = React.useState(!1), [hostEmail, setHostEmail] = React.useState(""), [hostPassword, setHostPassword] = React.useState(""), [hostRegistrationCode, setHostRegistrationCode] = React.useState(""), [progress, setProgress] = React.useState(void 0), progressRun = React.useRef(0), qrFlowRun = React.useRef(0), pageRef = React.useRef(null), [notice, setNotice] = React.useState(void 0), [error, setError] = React.useState(void 0), [sidebarEntry, setSidebarEntry] = React.useState(() => props.sidebarEntry.read());
      React.useEffect(
        () => props.sidebarEntry.subscribe(() => setSidebarEntry(props.sidebarEntry.read())),
        [props.sidebarEntry]
      ), React.useEffect(() => {
        props.control("settings.get").then((view) => props.sidebarEntry.publish(view.config.sidebar?.entry ?? "standard")).catch(() => {
        });
      }, [props.control, props.sidebarEntry]), React.useEffect(() => {
        open || (setDevicesOpen(!1), qrFlowRun.current += 1, setBusy(!1));
      }, [open]), React.useEffect(() => {
        if (!open) return;
        let frame = window.requestAnimationFrame(() => pageRef.current?.focus());
        return () => window.cancelAnimationFrame(frame);
      }, [open]), React.useEffect(() => {
        if (!open) return;
        let closeOnEscape = (event) => {
          if (event.key === "Escape") {
            if (devicesOpen) {
              event.stopPropagation(), setDevicesOpen(!1);
              return;
            }
            setOpen(!1);
          }
        };
        return window.addEventListener("keydown", closeOnEscape), () => window.removeEventListener("keydown", closeOnEscape);
      }, [open, devicesOpen]), React.useEffect(() => {
        if (!devicesOpen) return;
        let closeOnPointer = (event) => {
          let target = event.target;
          target instanceof Element && target.closest(".xcodexRemoteConnectedMenu") === null && setDevicesOpen(!1);
        };
        return window.addEventListener("mousedown", closeOnPointer), () => window.removeEventListener("mousedown", closeOnPointer);
      }, [devicesOpen]), React.useEffect(() => {
        (status?.host?.connectedClients?.length ?? 0) === 0 && setDevicesOpen(!1);
      }, [status?.host?.connectedClients?.length]), React.useEffect(() => {
        props.control("status").then(setStatus).catch(() => {
        });
      }, []), React.useEffect(() => {
        status?.serverUrl !== void 0 && setLoginServerUrl(status.serverUrl), setPairingServerUrl(void 0), setLoginMethod((current) => current === "device_pairing" ? "password" : current);
      }, [status?.serverUrl]), React.useEffect(() => {
        let remoteActive2 = status?.mode === "remote";
        return document.documentElement.classList.toggle("xcodexRemoteTargetActive", remoteActive2), () => {
          remoteActive2 && document.documentElement.classList.remove("xcodexRemoteTargetActive");
        };
      }, [status?.mode]);
      let startQrLogin = async (provider) => {
        let run = ++qrFlowRun.current;
        setBusy(!0), setError(void 0), setQrExpired(!1);
        try {
          let session = await props.control("client.account.qr.start", { provider }), image = await import_qrcode3.default.toDataURL(session.scanUrl, {
            width: 184,
            margin: 1,
            errorCorrectionLevel: "L"
          });
          if (run !== qrFlowRun.current) return;
          setQrSession(session), setQrImage(image);
        } catch (reason2) {
          run === qrFlowRun.current && setError(messageOf(reason2, t));
        } finally {
          run === qrFlowRun.current && setBusy(!1);
        }
      };
      React.useEffect(() => {
        !open || !needsAuthorization || savingServer || serverDirty || providersLoading || loginMethod === "password" || !oauthProviders.some((item) => `oauth:${item.id}` === loginMethod) || qrSession !== void 0 || qrExpired || startQrLogin(loginMethod.slice(6));
      }, [open, needsAuthorization, providersLoading, oauthProviders, loginMethod, qrSession, qrExpired, savingServer, serverDirty]), React.useEffect(() => {
        if (!open || savingServer || serverDirty || loginMethod === "password" || qrSession === void 0) return;
        let active = !0, polling = !1, settled = !1, run = qrFlowRun.current, timer, poll = () => {
          polling || settled || (polling = !0, props.control("client.account.qr.poll", { qrId: qrSession.qrId }).then(async (result) => {
            if (!(!active || settled || run !== qrFlowRun.current))
              if (result.status === "complete") {
                settled = !0, timer !== void 0 && window.clearInterval(timer), setBusy(!0), setError(void 0), setQrExpired(!1);
                try {
                  let [nextDevices, nextStatus] = await Promise.all([
                    props.control("devices"),
                    props.control("status")
                  ]);
                  active && run === qrFlowRun.current && (setDevices(nextDevices), setStatus(nextStatus), setNeedsAuthorization(!1));
                } catch (reason2) {
                  active && run === qrFlowRun.current && setError(connectionErrorMessageFor(reason2, t));
                } finally {
                  run === qrFlowRun.current && (setQrSession(void 0), setQrImage(void 0), setBusy(!1));
                }
              } else result.status === "expired" && (settled = !0, timer !== void 0 && window.clearInterval(timer), setQrExpired(!0), setQrSession(void 0), setQrImage(void 0));
          }).catch((reason2) => {
            active && !settled && run === qrFlowRun.current && setError(messageOf(reason2, t));
          }).finally(() => {
            polling = !1;
          }));
        };
        return poll(), timer = window.setInterval(poll, 1500), () => {
          active = !1, timer !== void 0 && window.clearInterval(timer);
        };
      }, [open, loginMethod, qrSession, savingServer, serverDirty]);
      let selectLoginMethod = (method) => {
        loginMethodManuallySelected.current = !0, method !== loginMethod && (qrFlowRun.current += 1, setLoginMethod(method), setQrSession(void 0), setQrImage(void 0), setQrExpired(!1), setError(void 0));
      }, orderedQrProviders = [...oauthProviders].sort((a, b) => +(b.id === props.preferredQrProvider) - +(a.id === props.preferredQrProvider)), selectedProvider = oauthProviders.find((item) => `oauth:${item.id}` === loginMethod), scanLabel = t("scanWithProvider", { provider: selectedProvider?.displayName ?? "" }), passwordVisible = !savingServer && !serverDirty && loginMethod === "password" && (loginMethodManuallySelected.current || !providersLoading && oauthProviders.length === 0), qrLoginTab = (provider) => React.createElement("button", {
        key: provider.id,
        type: "button",
        role: "tab",
        id: `xcodex-remote-oauth:${provider.id}-tab`,
        "aria-selected": loginMethod === `oauth:${provider.id}`,
        "aria-controls": `xcodex-remote-oauth:${provider.id}-panel`,
        className: loginMethod === `oauth:${provider.id}` ? "isActive" : "",
        disabled: busy,
        onClick: () => selectLoginMethod(`oauth:${provider.id}`)
      }, t("providerLogin", { provider: provider.displayName })), selectHost = async (host) => {
        setBusy(!0), setError(void 0), setConnectingHost(host), setCodexWorkspaces([]), setCursorWorkspaces([]), setAntigravityWorkspaces([]), setPiWorkspaces([]), setOpencodeWorkspaces([]), setClaudeWorkspaces([]), setHermesWorkspaces([]), setShowAllWorkspaces(!1), setShowAllCodexWorkspaces(!1), setShowAllCursorWorkspaces(!1), setShowAllAntigravityWorkspaces(!1), setShowAllPiWorkspaces(!1), setShowAllOpencodeWorkspaces(!1), setShowAllClaudeWorkspaces(!1), setShowAllHermesWorkspaces(!1);
        try {
          let result = await runConnectHostProgress(
            status?.preferredTransports,
            host.deviceId,
            props.control,
            { label: "remoteProgressLoadingWorkspaces", detail: "remoteProgressLoadingWorkspacesDetail" },
            setProgress,
            progressRun,
            async () => {
              let nextWorkspaces = await props.control("workspaces.list", {
                targetDeviceId: host.deviceId
              }), [
                nextCodexWorkspaces,
                nextCursorWorkspaces,
                nextAntigravityWorkspaces,
                nextPiWorkspaces,
                nextOpencodeWorkspaces,
                nextClaudeWorkspaces,
                nextHermesWorkspaces,
                nextStatus
              ] = await Promise.all([
                props.control("codex.workspaces.list", { targetDeviceId: host.deviceId }).catch(() => []),
                props.control("cursor.workspaces.list", { targetDeviceId: host.deviceId }).catch(() => []),
                props.control("antigravity.workspaces.list", { targetDeviceId: host.deviceId }).catch(() => []),
                props.control("pi.workspaces.list", { targetDeviceId: host.deviceId }).catch(() => []),
                props.control("opencode.workspaces.list", { targetDeviceId: host.deviceId }).catch(() => []),
                props.control("claude.workspaces.list", { targetDeviceId: host.deviceId }).catch(() => []),
                props.control("hermes.workspaces.list", { targetDeviceId: host.deviceId }).catch(() => []),
                props.control("status").catch(() => {
                })
              ]);
              return nextStatus !== void 0 && setStatus(nextStatus), {
                workspaces: nextWorkspaces,
                codexWorkspaces: nextCodexWorkspaces,
                cursorWorkspaces: nextCursorWorkspaces,
                antigravityWorkspaces: nextAntigravityWorkspaces,
                piWorkspaces: nextPiWorkspaces,
                opencodeWorkspaces: nextOpencodeWorkspaces,
                claudeWorkspaces: nextClaudeWorkspaces,
                hermesWorkspaces: nextHermesWorkspaces,
                status: nextStatus
              };
            },
            (result2) => connectedProgress(result2.status)
          );
          setWorkspaces(result.workspaces), setCodexWorkspaces(result.codexWorkspaces), setCursorWorkspaces(result.cursorWorkspaces), setAntigravityWorkspaces(result.antigravityWorkspaces), setPiWorkspaces(result.piWorkspaces), setOpencodeWorkspaces(result.opencodeWorkspaces), setClaudeWorkspaces(result.claudeWorkspaces), setHermesWorkspaces(result.hermesWorkspaces), setWorkspaceBackend("harness"), setCodexWorkspaceId(void 0), setCursorWorkspaceId(void 0), setAntigravityWorkspaceId(void 0), setPiWorkspaceId(void 0), setOpencodeWorkspaceId(void 0), setClaudeWorkspaceId(void 0), setHermesWorkspaceId(void 0), setSelectedHost(host), setPath(""), setAddingWorkspace(!1), setDirectory(void 0);
        } catch (reason2) {
          setError(connectionErrorMessageFor(reason2, t));
        } finally {
          setConnectingHost(void 0), setBusy(!1);
        }
      }, browseDirectory = async (nextPath) => {
        if (selectedHost !== void 0) {
          setBusy(!0), setError(void 0);
          try {
            let listing = await props.control("directory.list", {
              targetDeviceId: selectedHost.deviceId,
              ...nextPath === void 0 ? {} : { path: nextPath }
            });
            setDirectory(listing), setCodexWorkspaceId(void 0), setCursorWorkspaceId(void 0), setAntigravityWorkspaceId(void 0), setPiWorkspaceId(void 0), setOpencodeWorkspaceId(void 0), setClaudeWorkspaceId(void 0), setHermesWorkspaceId(void 0), setPath(listing.path);
          } catch (reason2) {
            setError(connectionErrorMessageFor(reason2, t));
          } finally {
            setBusy(!1);
          }
        }
      }, startAddingWorkspace = (backend) => {
        setAddingWorkspace(!0), setWorkspaceBackend(backend), setCodexWorkspaceId(void 0), setCursorWorkspaceId(void 0), setAntigravityWorkspaceId(void 0), setPiWorkspaceId(void 0), setOpencodeWorkspaceId(void 0), setClaudeWorkspaceId(void 0), setHermesWorkspaceId(void 0), setShowAllWorkspaces(!1), setShowAllCodexWorkspaces(!1), setShowAllCursorWorkspaces(!1), setShowAllAntigravityWorkspaces(!1), setShowAllPiWorkspaces(!1), setShowAllOpencodeWorkspaces(!1), setShowAllClaudeWorkspaces(!1), setShowAllHermesWorkspaces(!1), setDirectory(void 0), setPath(""), browseDirectory();
      }, cancelAddingWorkspace = () => {
        setAddingWorkspace(!1), setWorkspaceBackend("harness"), setCodexWorkspaceId(void 0), setCursorWorkspaceId(void 0), setAntigravityWorkspaceId(void 0), setPiWorkspaceId(void 0), setOpencodeWorkspaceId(void 0), setClaudeWorkspaceId(void 0), setHermesWorkspaceId(void 0), setDirectory(void 0), setPath("");
      }, refreshRemote = async () => {
        setBusy(!0), setNotice(void 0), setError(void 0);
        try {
          let nextStatus = await props.control("status");
          if (setStatus(nextStatus), nextStatus.controlUnavailable) {
            setNeedsAuthorization(void 0), setError(t("remoteControlUnavailable"));
            return;
          }
          if (nextStatus.startupError !== void 0) {
            setDevices([]), setNeedsAuthorization(void 0), setSelectedHost(void 0), setWorkspaces([]), setCodexWorkspaces([]), setCursorWorkspaces([]), setAntigravityWorkspaces([]), setPiWorkspaces([]), setOpencodeWorkspaces([]), setClaudeWorkspaces([]), setHermesWorkspaces([]), setShowAllWorkspaces(!1), setShowAllCodexWorkspaces(!1), setShowAllCursorWorkspaces(!1), setShowAllAntigravityWorkspaces(!1), setShowAllPiWorkspaces(!1), setShowAllOpencodeWorkspaces(!1), setShowAllClaudeWorkspaces(!1), setShowAllHermesWorkspaces(!1), setWorkspaceBackend("harness"), setCodexWorkspaceId(void 0), setCursorWorkspaceId(void 0), setAntigravityWorkspaceId(void 0), setPiWorkspaceId(void 0), setOpencodeWorkspaceId(void 0), setClaudeWorkspaceId(void 0), setHermesWorkspaceId(void 0), setPath(""), setAddingWorkspace(!1), setDirectory(void 0), setError(startupErrorMessage(nextStatus.startupError, t));
            return;
          }
          if (nextStatus.host?.pairingHostOnly) {
            setNeedsAuthorization(!nextStatus.host.authorized || nextStatus.host.accountRequired), setDevices([]), setDiscoveryUnavailable(!1), chooseAnotherHost();
            return;
          }
          if (!nextStatus.available) {
            setDevices([]), setNeedsAuthorization(!1), setSelectedHost(void 0), setWorkspaces([]), setCodexWorkspaces([]), setCursorWorkspaces([]), setAntigravityWorkspaces([]), setPiWorkspaces([]), setOpencodeWorkspaces([]), setClaudeWorkspaces([]), setHermesWorkspaces([]), setShowAllWorkspaces(!1), setShowAllCodexWorkspaces(!1), setShowAllCursorWorkspaces(!1), setShowAllAntigravityWorkspaces(!1), setShowAllPiWorkspaces(!1), setShowAllOpencodeWorkspaces(!1), setShowAllClaudeWorkspaces(!1), setShowAllHermesWorkspaces(!1), setWorkspaceBackend("harness"), setCodexWorkspaceId(void 0), setCursorWorkspaceId(void 0), setAntigravityWorkspaceId(void 0), setPiWorkspaceId(void 0), setOpencodeWorkspaceId(void 0), setClaudeWorkspaceId(void 0), setHermesWorkspaceId(void 0), setPath(""), setAddingWorkspace(!1), setDirectory(void 0);
            return;
          }
          try {
            if (nextStatus.clientAuthRequired)
              throw Object.assign(new Error("Sign in again."), { code: "AUTH_INVALID" });
            if (!(await props.control("client.authorization.status")).hasCredentials)
              throw Object.assign(new Error("Remote account authorization is required."), { code: "ACCOUNT_AUTH_REQUIRED" });
            setNeedsAuthorization(!1);
            let nextDevices = await props.control("devices");
            if (setDevices(nextDevices), setDiscoveryUnavailable(!1), selectedHost !== void 0) {
              let nextSelectedHost = nextDevices.find((device) => device.deviceId === selectedHost.deviceId);
              nextSelectedHost === void 0 ? (setSelectedHost(void 0), setWorkspaces([]), setCodexWorkspaces([]), setCursorWorkspaces([]), setAntigravityWorkspaces([]), setPiWorkspaces([]), setOpencodeWorkspaces([]), setClaudeWorkspaces([]), setHermesWorkspaces([]), setShowAllWorkspaces(!1), setShowAllCodexWorkspaces(!1), setShowAllCursorWorkspaces(!1), setShowAllAntigravityWorkspaces(!1), setShowAllPiWorkspaces(!1), setShowAllOpencodeWorkspaces(!1), setShowAllClaudeWorkspaces(!1), setShowAllHermesWorkspaces(!1), setWorkspaceBackend("harness"), setCodexWorkspaceId(void 0), setCursorWorkspaceId(void 0), setAntigravityWorkspaceId(void 0), setPiWorkspaceId(void 0), setOpencodeWorkspaceId(void 0), setClaudeWorkspaceId(void 0), setHermesWorkspaceId(void 0), setPath(""), setAddingWorkspace(!1), setDirectory(void 0)) : (setSelectedHost(nextSelectedHost), props.control("workspaces.list", { targetDeviceId: nextSelectedHost.deviceId }).then((w) => setWorkspaces(w)).catch(() => {
              }), props.control("codex.workspaces.list", { targetDeviceId: nextSelectedHost.deviceId }).then((w) => setCodexWorkspaces(w)).catch(() => {
              }), props.control("cursor.workspaces.list", { targetDeviceId: nextSelectedHost.deviceId }).then((w) => setCursorWorkspaces(w)).catch(() => {
              }), props.control("antigravity.workspaces.list", { targetDeviceId: nextSelectedHost.deviceId }).then((w) => setAntigravityWorkspaces(w)).catch(() => {
              }), props.control("pi.workspaces.list", { targetDeviceId: nextSelectedHost.deviceId }).then((w) => setPiWorkspaces(w)).catch(() => {
              }), props.control("opencode.workspaces.list", { targetDeviceId: nextSelectedHost.deviceId }).then((w) => setOpencodeWorkspaces(w)).catch(() => {
              }), props.control("claude.workspaces.list", { targetDeviceId: nextSelectedHost.deviceId }).then((w) => setClaudeWorkspaces(w)).catch(() => {
              }), props.control("hermes.workspaces.list", { targetDeviceId: nextSelectedHost.deviceId }).then((w) => setHermesWorkspaces(w)).catch(() => {
              }));
            }
          } catch (reason2) {
            let code = typeof reason2 == "object" && reason2 !== null && "code" in reason2 ? String(reason2.code) : "";
            ["ACCOUNT_AUTH_REQUIRED", "AUTH_INVALID", "AUTH_REQUIRED", "TOKEN_EXPIRED", "DEVICE_REVOKED", "DEVICE_OWNERSHIP_REQUIRED"].includes(code) ? (setDevices([]), setNeedsAuthorization(!0), setSelectedHost(void 0), setWorkspaces([]), setCodexWorkspaces([]), setCursorWorkspaces([]), setAntigravityWorkspaces([]), setPiWorkspaces([]), setOpencodeWorkspaces([]), setClaudeWorkspaces([]), setHermesWorkspaces([]), setShowAllWorkspaces(!1), setShowAllCodexWorkspaces(!1), setShowAllCursorWorkspaces(!1), setShowAllAntigravityWorkspaces(!1), setShowAllPiWorkspaces(!1), setShowAllOpencodeWorkspaces(!1), setShowAllClaudeWorkspaces(!1), setShowAllHermesWorkspaces(!1), setWorkspaceBackend("harness"), setCodexWorkspaceId(void 0), setCursorWorkspaceId(void 0), setAntigravityWorkspaceId(void 0), setPiWorkspaceId(void 0), setOpencodeWorkspaceId(void 0), setClaudeWorkspaceId(void 0), setHermesWorkspaceId(void 0), setPath(""), setAddingWorkspace(!1), setDirectory(void 0)) : code === "CONNECTION_FAILED" || messageOf(reason2, t) === t("serverUnavailableError") ? setDiscoveryUnavailable(!0) : setError(messageOf(reason2, t));
          }
        } catch (reason2) {
          setError(connectionErrorMessageFor(reason2, t));
        } finally {
          setBusy(!1);
        }
      }, show = async () => {
        setShowAllWorkspaces(!1), setShowAllCodexWorkspaces(!1), setShowAllCursorWorkspaces(!1), setShowAllAntigravityWorkspaces(!1), setShowAllPiWorkspaces(!1), setShowAllOpencodeWorkspaces(!1), setShowAllClaudeWorkspaces(!1), setShowAllHermesWorkspaces(!1), setOpen(!0), await refreshRemote();
      };
      React.useEffect(() => props.subscribeOpen(() => {
        show();
      }), [props.subscribeOpen, show]), React.useEffect(() => props.statusFeed.subscribe((next) => {
        setStatus(next), next.host?.pairingHostOnly && (setNeedsAuthorization(!next.host.authorized || next.host.accountRequired), setDevices([]), setSelectedHost(void 0), setConnectingHost(void 0)), next.host?.online && setDiscoveryUnavailable(!1);
      }), [props.statusFeed]);
      let chooseAnotherHost = () => {
        setSelectedHost(void 0), setWorkspaces([]), setCodexWorkspaces([]), setCursorWorkspaces([]), setAntigravityWorkspaces([]), setPiWorkspaces([]), setOpencodeWorkspaces([]), setClaudeWorkspaces([]), setHermesWorkspaces([]), setShowAllWorkspaces(!1), setShowAllCodexWorkspaces(!1), setShowAllCursorWorkspaces(!1), setShowAllAntigravityWorkspaces(!1), setShowAllPiWorkspaces(!1), setShowAllOpencodeWorkspaces(!1), setShowAllClaudeWorkspaces(!1), setShowAllHermesWorkspaces(!1), setWorkspaceBackend("harness"), setCodexWorkspaceId(void 0), setCursorWorkspaceId(void 0), setAntigravityWorkspaceId(void 0), setPiWorkspaceId(void 0), setOpencodeWorkspaceId(void 0), setClaudeWorkspaceId(void 0), setHermesWorkspaceId(void 0), setDirectory(void 0), setPath(""), setAddingWorkspace(!1), setError(void 0);
      }, resetLoginFlow = () => {
        providerRequestRun.current += 1, qrFlowRun.current += 1, setQrSession(void 0), setQrImage(void 0), setQrExpired(!1), setOAuthProviders([]), setPairingServerUrl(void 0), setProvidersFailed(!1), setProvidersLoading(!1), setLoginMethod("password"), loginMethodManuallySelected.current = !1, setPassword(""), setError(void 0), setNotice(void 0);
      }, saveLoginServer = async (serverUrlOverride) => {
        let nextServerUrl = (serverUrlOverride ?? loginServerUrl).trim();
        if (!(nextServerUrl === "" || savingServer)) {
          resetLoginFlow(), setSavingServer(!0), setBusy(!0);
          try {
            if ((await props.control("settings.server.set", { serverUrl: nextServerUrl })).applies !== "live") {
              setNotice(t("serverSaved"));
              return;
            }
            let nextStatus = await props.control("status");
            setStatus(nextStatus), setLoginServerUrl(nextStatus.serverUrl ?? loginServerUrl.trim()), setEditingServer(!1), setProviderReload((value) => value + 1);
          } catch (reason2) {
            setError(messageOf(reason2, t));
          } finally {
            setSavingServer(!1), setBusy(!1);
          }
        }
      }, signInClient = async () => {
        if (!(serverDirty || savingServer || email.trim() === "" || password === "" || loginServerUrl.trim() === "")) {
          setBusy(!0), setError(void 0);
          try {
            status?.clientAuthRequired ? await props.control("client.account.login", { email: email.trim(), password }) : await props.control("settings.configure", {
              role: "client",
              serverUrl: loginServerUrl.trim(),
              email: email.trim(),
              password
            }), setDevices(await props.control("devices")), setStatus(await props.control("status")), setNeedsAuthorization(!1), setPassword("");
          } catch (reason2) {
            setError(connectionErrorMessageFor(reason2, t));
          } finally {
            setBusy(!1);
          }
        }
      }, authorizeHost = async (kind) => {
        if (!(kind === "account" && (hostEmail.trim() === "" || hostPassword === "")) && !(kind === "code" && hostRegistrationCode.trim() === "")) {
          setBusy(!0), setError(void 0);
          try {
            kind === "account" ? (await props.control("host.account.login", { email: hostEmail.trim(), password: hostPassword }), setHostPassword("")) : (await props.control("host.registration-code.submit", { code: hostRegistrationCode.trim() }), setHostRegistrationCode("")), setStatus(await props.control("status"));
          } catch (reason2) {
            setError(connectionErrorMessageFor(reason2, t));
          } finally {
            setBusy(!1);
          }
        }
      }, openLocalWorkspaces = async () => {
        setBusy(!0), setError(void 0);
        try {
          await props.control("mode.set", { mode: "local" }), window.location.reload();
        } catch (reason2) {
          setError(messageOf(reason2, t)), setBusy(!1);
        }
      }, setCurrentDeviceControl = async (enabled) => {
        setBusy(!0), setError(void 0);
        try {
          setStatus(await props.control("host.authorization.set", { enabled }));
        } catch (reason2) {
          setError(messageOf(reason2, t));
        } finally {
          setBusy(!1);
        }
      }, logoutRemote = async () => {
        qrFlowRun.current += 1, progressRun.current += 1, setBusy(!0), setError(void 0);
        try {
          await props.control("settings.logout"), setDevices([]), setSelectedHost(void 0), setConnectingHost(void 0), setWorkspaces([]), setCodexWorkspaces([]), setCursorWorkspaces([]), setAntigravityWorkspaces([]), setPiWorkspaces([]), setOpencodeWorkspaces([]), setClaudeWorkspaces([]), setHermesWorkspaces([]), setDirectory(void 0), setPath(""), setPassword(""), setProgress(void 0), setNeedsAuthorization(!0), setQrSession(void 0), setQrImage(void 0), setQrExpired(!1), setStatus(await props.control("status"));
        } catch (reason2) {
          setError(messageOf(reason2, t));
        } finally {
          setBusy(!1);
        }
      }, openWorkspace = async (selection) => {
        let targetBackend = selection?.backend ?? workspaceBackend, targetPath = (selection?.path ?? path).trim(), targetCodexWorkspaceId = selection?.backend === "codex" ? selection.workspaceId : selection === void 0 ? codexWorkspaceId : void 0, targetCursorWorkspaceId = selection?.backend === "cursor" ? selection.workspaceId : selection === void 0 ? cursorWorkspaceId : void 0, targetAntigravityWorkspaceId = selection?.backend === "antigravity" ? selection.workspaceId : selection === void 0 ? antigravityWorkspaceId : void 0, targetPiWorkspaceId = selection?.backend === "pi" ? selection.workspaceId : selection === void 0 ? piWorkspaceId : void 0, targetOpencodeWorkspaceId = selection?.backend === "opencode" ? selection.workspaceId : selection === void 0 ? opencodeWorkspaceId : void 0, targetClaudeWorkspaceId = selection?.backend === "claude" ? selection.workspaceId : selection === void 0 ? claudeWorkspaceId : void 0, targetHermesWorkspaceId = selection?.backend === "hermes" ? selection.workspaceId : selection === void 0 ? hermesWorkspaceId : void 0, createWorkspace = selection === void 0 && addingWorkspace;
        if (!(selectedHost === void 0 || targetPath === "" || !createWorkspace && targetBackend === "codex" && targetCodexWorkspaceId === void 0 || !createWorkspace && targetBackend === "cursor" && targetCursorWorkspaceId === void 0 && targetPath === "" || !createWorkspace && targetBackend === "antigravity" && targetAntigravityWorkspaceId === void 0 && targetPath === "")) {
          setBusy(!0), setError(void 0);
          try {
            let nextStatus = await (targetBackend === "codex" ? createWorkspace ? props.control("codex.workspace.create", {
              targetDeviceId: selectedHost.deviceId,
              path: targetPath
            }) : props.control("codex.workspace.open", {
              targetDeviceId: selectedHost.deviceId,
              workspaceId: targetCodexWorkspaceId
            }) : targetBackend !== "harness" ? (() => {
              let workspaceId = {
                cursor: targetCursorWorkspaceId,
                antigravity: targetAntigravityWorkspaceId,
                pi: targetPiWorkspaceId,
                opencode: targetOpencodeWorkspaceId,
                claude: targetClaudeWorkspaceId,
                hermes: targetHermesWorkspaceId
              }[targetBackend];
              return createWorkspace || workspaceId === void 0 ? props.control(`${targetBackend}.workspace.create`, { targetDeviceId: selectedHost.deviceId, path: targetPath }) : props.control(`${targetBackend}.workspace.open`, { targetDeviceId: selectedHost.deviceId, workspaceId });
            })() : props.control("workspace.open", {
              targetDeviceId: selectedHost.deviceId,
              path: targetPath
            }));
            setStatus(nextStatus), nextStatus.workspaceSelection !== void 0 && window.sessionStorage.setItem(pendingWorkspaceSelectionKey, JSON.stringify(nextStatus.workspaceSelection)), window.location.reload();
          } catch (reason2) {
            setError(messageOf(reason2, t)), setBusy(!1);
          }
        }
      }, reauth = status?.clientAuthRequired === !0, remoteLabel = reauth ? t("clientSignInAgain") : status?.mode === "remote" ? t("activeRemote", { name: status.target?.name ?? t("host") }) : t("remoteEntry"), remoteActionLabel = !reauth && status?.mode === "remote" ? `${remoteLabel} \xB7 ${t("exitRemote")}` : remoteLabel, visibleWorkspaces = showAllWorkspaces ? workspaces : workspaces.slice(0, 3), visibleCodexWorkspaces = showAllCodexWorkspaces ? codexWorkspaces : codexWorkspaces.slice(0, 3), visibleCursorWorkspaces = showAllCursorWorkspaces ? cursorWorkspaces : cursorWorkspaces.slice(0, 3), visibleAntigravityWorkspaces = showAllAntigravityWorkspaces ? antigravityWorkspaces : antigravityWorkspaces.slice(0, 3), visiblePiWorkspaces = showAllPiWorkspaces ? piWorkspaces : piWorkspaces.slice(0, 3), visibleOpencodeWorkspaces = showAllOpencodeWorkspaces ? opencodeWorkspaces : opencodeWorkspaces.slice(0, 3), visibleClaudeWorkspaces = showAllClaudeWorkspaces ? claudeWorkspaces : claudeWorkspaces.slice(0, 3), visibleHermesWorkspaces = showAllHermesWorkspaces ? hermesWorkspaces : hermesWorkspaces.slice(0, 3), codexAvailable = status?.remoteFeatures?.codex === !0, cursorAvailable = status?.remoteFeatures?.cursor === !0, antigravityAvailable = status?.remoteFeatures?.antigravity === !0, piAvailable = status?.remoteFeatures?.pi === !0, opencodeAvailable = status?.remoteFeatures?.opencode === !0, claudeAvailable = status?.remoteFeatures?.claude === !0, hermesAvailable = status?.remoteFeatures?.hermes === !0, rawUpdate = status?.update, updateInfo = rawUpdate !== void 0 && typeof rawUpdate.currentVersion == "string" && typeof rawUpdate.latestVersion == "string" ? rawUpdate : void 0, localUpdateAvailable = updateInfo !== void 0 && compareVersions(updateInfo.currentVersion, updateInfo.latestVersion) < 0, updateNotice = updateInfo !== void 0 && localUpdateAvailable ? t("updateAvailable", { latest: updateInfo.latestVersion, current: updateInfo.currentVersion }) : void 0, selfUpdatePhase = status?.selfUpdate?.phase ?? "idle", selfUpdateActive = selfUpdatePhase !== "idle" && selfUpdatePhase !== "failed", handleUpdateButtonClick = React.useCallback(async () => {
        if (!(selfUpdateBusy || selfUpdateActive)) {
          if (localUpdateAvailable) {
            let latest = status?.update?.latestVersion ?? "";
            if (!window.confirm(t("updateConfirmPrompt", { latest, current: status?.update?.currentVersion ?? "" }))) return;
            setSelfUpdateBusy(!0);
            try {
              await props.control("update.start", { version: latest });
            } catch {
            } finally {
              setSelfUpdateBusy(!1);
            }
            return;
          }
          setSelfUpdateBusy(!0);
          try {
            await props.control("update.check");
          } catch {
          } finally {
            setSelfUpdateBusy(!1);
          }
        }
      }, [props.control, selfUpdateBusy, selfUpdateActive, localUpdateAvailable, status?.update?.latestVersion, status?.update?.currentVersion, t]), deviceUpdateAvailable = (device) => updateInfo !== void 0 && device.clientVersion !== void 0 && compareVersions(device.clientVersion, updateInfo.latestVersion) < 0, selectedHostDetails = selectedHost === void 0 ? void 0 : [
        formatPlatform(selectedHost.platform),
        selectedHost.harnessVersion === void 0 ? void 0 : t("harnessVersion", { version: selectedHost.harnessVersion }),
        selectedHost.clientVersion === void 0 ? void 0 : t("pluginVersion", { version: selectedHost.clientVersion }),
        deviceUpdateAvailable(selectedHost) ? t("updateAvailableTag") : void 0
      ].filter(Boolean).join(" \xB7 "), connectedClients = status?.host?.connectedClients ?? [], connectedCount = connectedClients.length, connectedCountLabel = t("connectedClientCount", { count: connectedCount }), connectedMenu = !needsAuthorization && status?.hostAuthorizationAvailable === !0 ? React.createElement(
        "div",
        {
          className: `xcodexRemoteConnectedMenu${devicesOpen ? " isOpen" : ""}`
        },
        React.createElement("a", {
          href: connectedCount > 0 ? "#connected-devices" : void 0,
          className: `xcodexRemoteConnectedCount${connectedCount > 0 ? " isOnline isInteractive" : ""}`,
          "aria-expanded": connectedCount > 0 ? devicesOpen : void 0,
          "aria-haspopup": connectedCount > 0 ? "dialog" : void 0,
          title: connectedCountLabel,
          "aria-label": connectedCountLabel,
          onClick: (event) => {
            event.preventDefault(), connectedCount !== 0 && setDevicesOpen((current) => !current);
          }
        }, connectedCountLabel),
        devicesOpen && connectedCount > 0 ? React.createElement(
          "div",
          {
            className: "xcodexRemoteConnectedPanel",
            id: "connected-devices",
            role: "dialog",
            "aria-label": t("currentConnectedDevices")
          },
          React.createElement(
            "div",
            { className: "xcodexRemoteConnectedPanelHeader" },
            React.createElement("strong", { className: "xcodexRemoteConnectedPanelTitle" }, t("currentConnectedDevices")),
            React.createElement(ServerNotice, {
              countdownOnly: !0,
              offline: status?.host?.online === !1 && status.host.reconnecting,
              linked: connectedCount > 0,
              expiresAt: status?.host?.recoveryExpiresAt,
              t
            })
          ),
          React.createElement(
            "div",
            { className: "xcodexRemoteClientList", "aria-label": t("currentConnectedDevices") },
            ...connectedClients.map((client) => React.createElement(
              "div",
              {
                key: client.deviceId,
                className: "xcodexRemoteClientRow"
              },
              React.createElement(
                "span",
                null,
                React.createElement(
                  "span",
                  { className: "xcodexRemoteHostNameLine" },
                  React.createElement("strong", null, client.name.trim() === "" ? t("unknownDevice") : client.name),
                  null
                ),
                React.createElement("small", null, [
                  client.platform === void 0 ? void 0 : formatPlatform(client.platform),
                  connectedClientModeLabel(client.mode, t)
                ].filter(Boolean).join(" \xB7 "))
              ),
              React.createElement("small", { className: "xcodexRemoteClientOnline" }, t("connected"))
            ))
          )
        ) : null
      ) : null, serverUnavailable = discoveryUnavailable || status?.host?.online === !1 && status.host.reconnecting && (status.host.lastActiveAt !== void 0 || status.host.error === "CONNECTION_FAILED"), listedHosts = status?.host?.pairingHostOnly ? [] : connectingHost === void 0 ? devices : [connectingHost], computerIcon = React.createElement(
        "svg",
        {
          className: "xcodexRemoteComputerIcon",
          viewBox: "0 0 24 24",
          fill: "none",
          stroke: "currentColor",
          strokeWidth: 1.7,
          strokeLinecap: "round",
          strokeLinejoin: "round",
          "aria-hidden": !0
        },
        React.createElement("rect", { x: 3, y: 4, width: 18, height: 13, rx: 2 }),
        React.createElement("path", { d: "M8 21h8M12 17v4" })
      ), remoteActive = status?.mode === "remote", updateSuffix = localUpdateAvailable && props.wide ? React.createElement("span", {
        className: "xcodexRemoteUpdateSuffix",
        title: updateNotice,
        "aria-hidden": !0
      }, t("updateShort", { version: updateInfo?.latestVersion ?? "" })) : null, updateDot = localUpdateAvailable ? React.createElement("span", { className: "xcodexRemoteUpdateDot", title: t("updateBadge"), "aria-hidden": !0 }) : null, entry = React.createElement(
        "div",
        { className: `xcodexRemoteSidebarEntry${remoteActive ? " isActive" : ""}${props.wide ? " isWide" : " isRail"}${localUpdateAvailable ? " hasUpdate" : ""}` },
        React.createElement(remoteActive && props.wide && !reauth ? "div" : "button", {
          ...remoteActive && props.wide && !reauth ? {} : {
            type: "button",
            disabled: remoteActive && busy,
            onClick: () => void (remoteActive && !reauth ? openLocalWorkspaces() : show())
          },
          className: "xcodexRemoteModeButton",
          title: props.wide ? remoteLabel : remoteActionLabel,
          "aria-label": props.wide ? remoteLabel : remoteActionLabel
        }, computerIcon, props.wide ? React.createElement("span", { className: "xcodexRemoteSidebarLabel" }, remoteLabel) : null, props.wide ? updateSuffix : updateDot),
        remoteActive && props.wide ? React.createElement("button", {
          type: "button",
          className: "xcodexRemoteExitLink",
          disabled: busy,
          onClick: () => void openLocalWorkspaces()
        }, t("exitRemote")) : null
      ), accountEntry = React.createElement(
        "div",
        { className: `xcodexRemoteAccountEntry${remoteActive ? " isActive" : ""}` },
        React.createElement("button", {
          type: "button",
          className: "xcodexRemoteAccountEntryButton",
          disabled: remoteActive && busy,
          title: remoteActionLabel,
          "aria-label": remoteActionLabel,
          onClick: () => void (remoteActive && !reauth ? openLocalWorkspaces() : show())
        }, computerIcon, updateDot)
      ), compact = sidebarEntry === "compact" && props.wide && props.portal !== void 0;
      return React.createElement(
        React.Fragment,
        null,
        compact ? React.createElement(RemoteAccountEntry, { portal: props.portal, fallback: entry }, accountEntry) : entry,
        open ? renderBodyPortal(portal, React.createElement("div", {
          className: "xcodexRemoteBackdrop",
          role: "presentation",
          onMouseDown: (event) => {
            event.target === event.currentTarget && setOpen(!1);
          }
        }, React.createElement(
          "section",
          {
            className: `xcodexRemotePage${selectedHost === void 0 ? "" : " hasSelectedHost"}`,
            role: "dialog",
            "aria-modal": !0,
            "aria-label": selectedHost?.name ?? t("remoteTitle"),
            tabIndex: -1,
            ref: pageRef
          },
          React.createElement(
            "header",
            { className: "xcodexRemotePageHeader" },
            React.createElement(
              "div",
              { className: "xcodexRemotePageIntro" },
              React.createElement(
                "div",
                { className: "xcodexRemotePageTitleRow" },
                React.createElement("strong", null, selectedHost?.name ?? t("remoteTitle")),
                selectedHost === void 0 ? React.createElement("a", {
                  className: "xcodexRemoteStarLink",
                  href: "https://xcodex.vip",
                  target: "_blank",
                  rel: "noreferrer"
                }, t("starProject")) : null
              ),
              React.createElement("p", null, selectedHostDetails ?? t(status?.host?.pairingHostOnly ? "pairingHostOnly" : "remoteDescription"))
            ),
            React.createElement(
              "div",
              { className: "xcodexRemotePageActions" },
              selectedHost === void 0 ? null : React.createElement("button", {
                type: "button",
                className: "xcodexRemotePageBack",
                disabled: busy,
                title: t("backToHosts"),
                onClick: chooseAnotherHost
              }, t("backToHosts")),
              React.createElement("button", {
                type: "button",
                className: "xcodexRemotePageRefresh",
                disabled: busy,
                title: t("refreshRemote"),
                "aria-label": t("refreshRemote"),
                onClick: () => void refreshRemote()
              }, t("refreshRemoteShort")),
              React.createElement("button", { type: "button", className: "xcodexRemotePageClose", onClick: () => setOpen(!1), "aria-label": t("close") }, "\xD7")
            )
          ),
          React.createElement(
            "main",
            { className: "xcodexRemotePageBody" },
            status?.mode === "remote" ? React.createElement("button", {
              type: "button",
              className: "xcodexRemoteLocalLink",
              disabled: busy,
              onClick: () => void openLocalWorkspaces()
            }, t("openLocalWorkspaces")) : null,
            React.createElement(
              React.Fragment,
              null,
              needsAuthorization === void 0 && busy ? React.createElement("p", null, t("checkingConnection")) : null,
              needsAuthorization ? React.createElement(
                "section",
                { className: "xcodexRemoteEnable" },
                React.createElement(BrowserLogin, { control: props.control, t, serverUrl: status?.serverUrl, disabled: serverDirty || savingServer, onComplete: async () => {
                  setDevices(await props.control("devices")), setStatus(await props.control("status")), setNeedsAuthorization(!1);
                } }),
                React.createElement(
                  "div",
                  { className: "xcodexRemoteServiceAddress" },
                  React.createElement("span", null, t("currentServiceAddress")),
                  editingServer ? React.createElement(
                    "form",
                    {
                      className: "xcodexRemoteLoginServer",
                      onSubmit: (event) => {
                        event.preventDefault(), saveLoginServer();
                      }
                    },
                    React.createElement("input", {
                      id: "xcodex-remote-login-server",
                      type: "url",
                      required: !0,
                      "aria-label": t("serverUrl"),
                      value: loginServerUrl,
                      disabled: busy || savingServer,
                      autoComplete: "url",
                      placeholder: t("serverUrl"),
                      onChange: (event) => {
                        resetLoginFlow(), setLoginServerUrl(event.target.value);
                      }
                    }),
                    React.createElement("button", {
                      type: "submit",
                      disabled: busy || savingServer || loginServerUrl.trim() === ""
                    }, t(savingServer ? "saving" : "save")),
                    React.createElement("button", {
                      type: "button",
                      disabled: busy || savingServer,
                      onClick: () => {
                        resetLoginFlow(), setLoginServerUrl("https://agent.xcodex.vip"), saveLoginServer("https://agent.xcodex.vip");
                      }
                    }, t("restoreDefaultServiceAddress")),
                    React.createElement("button", {
                      type: "button",
                      disabled: busy || savingServer,
                      onClick: () => {
                        setLoginServerUrl(status?.serverUrl ?? "https://agent.xcodex.vip"), setEditingServer(!1);
                      }
                    }, t("cancelServiceAddressEdit"))
                  ) : React.createElement(
                    React.Fragment,
                    null,
                    React.createElement("a", {
                      href: status?.serverUrl ?? loginServerUrl,
                      target: "_blank",
                      rel: "noreferrer"
                    }, status?.serverUrl ?? loginServerUrl),
                    React.createElement("button", {
                      type: "button",
                      className: "xcodexRemoteServiceAddressEdit",
                      disabled: busy || savingServer,
                      title: t("editServiceAddress"),
                      "aria-label": t("editServiceAddress"),
                      onClick: () => setEditingServer(!0)
                    }, React.createElement("svg", {
                      viewBox: "0 0 24 24",
                      width: 16,
                      height: 16,
                      fill: "none",
                      stroke: "currentColor",
                      strokeWidth: 1.8,
                      strokeLinecap: "round",
                      strokeLinejoin: "round",
                      "aria-hidden": !0
                    }, React.createElement("path", { d: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4L16.5 3.5Z" })))
                  )
                )
              ) : null,
              needsAuthorization !== !1 ? null : React.createElement(
                React.Fragment,
                null,
                selectedHost === void 0 ? React.createElement(
                  "section",
                  { className: "xcodexRemoteHosts", "aria-label": t("chooseHost") },
                  status?.hostAuthorizationAvailable && status.host?.accountRequired ? React.createElement(
                    "section",
                    { className: "xcodexRemoteHostAccount" },
                    React.createElement("strong", null, t("thisMachineHost")),
                    React.createElement("p", null, t("hostSignInHint")),
                    React.createElement(BrowserLogin, { control: props.control, t, hostOnly: !0, serverUrl: status?.serverUrl, onComplete: async () => {
                      setStatus(await props.control("status"));
                    } })
                  ) : null,
                  React.createElement(
                    "div",
                    { className: "xcodexRemoteSectionHeading" },
                    React.createElement(
                      "div",
                      { className: "xcodexRemoteSectionTitle" },
                      React.createElement("strong", null, t(status?.host?.pairingHostOnly ? "thisMachineHost" : "chooseHost")),
                      status?.serverUrl !== void 0 && !status.host?.pairingHostOnly ? React.createElement("a", {
                        className: "xcodexRemoteManageHosts",
                        href: `${status.serverUrl}/app/hosts`,
                        target: "_blank",
                        rel: "noreferrer",
                        title: t("manageHosts")
                      }, t("manageHosts")) : null,
                      status?.hostAuthorizationAvailable ? React.createElement(
                        "div",
                        { className: "xcodexRemoteHostControlToggle" },
                        React.createElement("span", null, t("allowControlDevice")),
                        React.createElement("input", {
                          type: "checkbox",
                          role: "switch",
                          disabled: busy,
                          "aria-label": t("allowControlDevice"),
                          checked: status.host?.authorized === !0,
                          onChange: (event) => void setCurrentDeviceControl(event.target.checked)
                        })
                      ) : null,
                      connectedMenu
                    )
                  ),
                  React.createElement("div", {
                    className: `xcodexRemoteHostList${connectingHost === void 0 ? "" : " isCollapsed"}`,
                    "aria-busy": connectingHost === void 0 ? void 0 : !0
                  }, listedHosts.length === 0 ? error !== void 0 ? null : React.createElement("p", null, t(busy ? "checkingConnection" : status?.host?.pairingHostOnly ? "pairingHostOnly" : "noRemoteHosts")) : listedHosts.map((device) => React.createElement(
                    "button",
                    {
                      type: "button",
                      key: device.deviceId,
                      disabled: busy || serverUnavailable || !device.online,
                      "aria-current": connectingHost?.deviceId === device.deviceId ? "true" : void 0,
                      onClick: () => void selectHost(device)
                    },
                    React.createElement(
                      "span",
                      null,
                      React.createElement("strong", null, device.name),
                      React.createElement("small", null, [
                        formatPlatform(device.platform),
                        device.harnessVersion === void 0 ? void 0 : t("harnessVersion", { version: device.harnessVersion }),
                        device.clientVersion === void 0 ? void 0 : t("pluginVersion", { version: device.clientVersion }),
                        deviceUpdateAvailable(device) ? t("updateAvailableTag") : void 0
                      ].filter(Boolean).join(" \xB7 "))
                    ),
                    React.createElement("small", null, t(serverUnavailable ? "unavailable" : device.online ? "online" : "offline"))
                  )))
                ) : null,
                React.createElement(RemoteProgressView, { progress, t }),
                selectedHost === void 0 ? connectingHost === void 0 ? React.createElement(
                  React.Fragment,
                  null,
                  status?.host?.pairingHostOnly ? null : React.createElement("p", { className: "xcodexRemoteHint" }, t("selectHostHint")),
                  React.createElement(
                    "footer",
                    { className: "xcodexRemoteAccountFooter" },
                    React.createElement(
                      "span",
                      { className: "xcodexRemoteHostNameLine" },
                      React.createElement("span", null, status?.target?.name ?? status?.deviceName ?? (status?.host?.account === void 0 ? t("account") : displayRemoteAccount(status.host.account))),
                      React.createElement(ServerNotice, {
                        offline: discoveryUnavailable || status?.host?.online === !1 && status.host.reconnecting,
                        linked: connectedCount > 0 || status?.connected === !0,
                        expiresAt: status?.host?.recoveryExpiresAt ?? status?.network?.recoveryExpiresAt,
                        t
                      })
                    ),
                    (() => {
                      if (selfUpdatePhase === "downloading" || selfUpdatePhase === "verifying" || selfUpdatePhase === "installing")
                        return React.createElement("button", { className: "xcodexRemoteAccountUpdate isBusy", type: "button", disabled: !0, title: t("selfUpdateChecking") }, t("selfUpdateInstalling"));
                      if (selfUpdatePhase === "awaiting_restart")
                        return React.createElement("button", { className: "xcodexRemoteAccountUpdate isAwaiting", type: "button", disabled: !0, title: t("selfUpdateAwaitingRestart") }, t("selfUpdateAwaitingRestart"));
                      if (selfUpdatePhase === "active")
                        return React.createElement("button", { className: "xcodexRemoteAccountUpdate isDone", type: "button", disabled: !0, title: t("selfUpdateActive") }, t("selfUpdateActive"));
                      if (status?.selfUpdate === void 0)
                        return localUpdateAvailable ? React.createElement("a", {
                          className: "xcodexRemoteAccountUpdate",
                          href: "https://github.com/XAgent-Xcoder/Xagent/releases",
                          target: "_blank",
                          rel: "noreferrer",
                          title: updateNotice
                        }, t("updateAvailableShort", { version: updateInfo?.latestVersion ?? "" })) : null;
                      if (selfUpdatePhase === "failed") {
                        let reason2 = status?.selfUpdate?.failure;
                        return React.createElement("button", { className: "xcodexRemoteAccountUpdate isFailed", type: "button", disabled: selfUpdateBusy, onClick: () => void handleUpdateButtonClick(), title: reason2 === void 0 ? t("selfUpdateFailed") : `${t("selfUpdateFailed")} (${reason2})` }, reason2 === void 0 ? t("selfUpdateFailed") : `${t("selfUpdateFailed")} (${reason2})`);
                      }
                      if (localUpdateAvailable)
                        return React.createElement("button", { className: "xcodexRemoteAccountUpdate", type: "button", disabled: selfUpdateBusy, onClick: () => void handleUpdateButtonClick(), title: t("updateCheckTitle", { label: t("selfUpdateButton") }) }, t("selfUpdateButton"));
                      let checked = updateInfo !== void 0;
                      return React.createElement("button", { className: "xcodexRemoteAccountUpdate", type: "button", disabled: selfUpdateBusy, onClick: () => void handleUpdateButtonClick(), title: t("updateCheckTitle", { label: t(checked ? "selfUpdateUpToDate" : "selfUpdateNotChecked") }) }, t(checked ? "selfUpdateUpToDate" : "selfUpdateNotChecked"));
                    })(),
                    props.openSettings === void 0 ? null : React.createElement("button", {
                      type: "button",
                      className: "xcodexRemoteAccountSettings",
                      onClick: props.openSettings,
                      "aria-label": t("settings"),
                      title: t("settings")
                    }, t("settings")),
                    React.createElement("button", {
                      type: "button",
                      className: "xcodexRemoteAccountExit",
                      disabled: busy,
                      onClick: () => void logoutRemote()
                    }, t("exitRemoteAccount"))
                  ),
                  React.createElement(DeviceManagement, { control: props.control, t, busy, localDeviceIds: [status?.host?.deviceId, status?.deviceId].filter((id) => !!id) })
                ) : null : React.createElement(
                  "section",
                  { className: "xcodexRemoteBrowser", "aria-label": t("chooseDirectory") },
                  React.createElement(
                    "div",
                    { className: "xcodexRemoteSectionHeading xcodexRemoteWorkspaceHeading" },
                    React.createElement("strong", null, t(addingWorkspace ? workspaceBackend === "codex" ? "addCodexWorkspace" : workspaceBackend === "cursor" ? "addCursorWorkspace" : workspaceBackend === "antigravity" ? "addAntigravityWorkspace" : workspaceBackend === "pi" ? "addPiWorkspace" : workspaceBackend === "claude" ? "addClaudeWorkspace" : workspaceBackend === "hermes" ? "addHermesWorkspace" : workspaceBackend === "opencode" ? "addOpencodeWorkspace" : "addRemoteWorkspace" : "existingWorkspaces")),
                    addingWorkspace ? React.createElement("button", {
                      type: "button",
                      className: "xcodexRemoteCancelWorkspace",
                      disabled: busy,
                      onClick: cancelAddingWorkspace
                    }, t("cancelAddWorkspace")) : React.createElement("button", {
                      type: "button",
                      className: "xcodexRemoteAddWorkspace",
                      disabled: busy,
                      title: t("addRemoteWorkspace"),
                      "aria-label": t("addRemoteWorkspace"),
                      onClick: () => startAddingWorkspace("harness")
                    }, React.createElement("svg", {
                      className: "xcodexRemoteAddWorkspaceIcon",
                      viewBox: "0 0 16 16",
                      "aria-hidden": !0,
                      focusable: !1
                    }, React.createElement("path", { d: "M8 3v10M3 8h10", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" })))
                  ),
                  addingWorkspace ? React.createElement(
                    "div",
                    { className: "xcodexRemoteFolderBrowser" },
                    directory === void 0 ? React.createElement("p", null, t("loadingDirectory")) : React.createElement(
                      React.Fragment,
                      null,
                      React.createElement(
                        "nav",
                        { className: "xcodexRemoteCrumbs", "aria-label": t("currentDirectory") },
                        directory.crumbs.map((crumb) => React.createElement("button", {
                          type: "button",
                          key: crumb.path,
                          disabled: busy || crumb.path === directory.path,
                          onClick: () => void browseDirectory(crumb.path)
                        }, crumb.path === directory.home ? "\u2302" : crumb.name))
                      ),
                      React.createElement("div", { className: "xcodexRemoteFolderList" }, directory.entries.filter((entry2) => !entry2.hidden).length === 0 ? React.createElement("p", null, t("emptyDirectory")) : directory.entries.filter((entry2) => !entry2.hidden).map((entry2) => React.createElement("button", {
                        type: "button",
                        key: entry2.path,
                        disabled: busy,
                        onClick: () => void browseDirectory(entry2.path)
                      }, React.createElement("span", { "aria-hidden": !0 }, "\u25B1"), React.createElement("span", null, entry2.name)))),
                      directory.truncated ? React.createElement("small", null, t("directoryTruncated")) : null
                    )
                  ) : React.createElement(
                    "div",
                    { className: "xcodexRemoteWorkspaceLists" },
                    React.createElement(
                      React.Fragment,
                      null,
                      React.createElement(
                        "div",
                        { id: workspaceListId, className: "xcodexRemoteDirectoryList" },
                        workspaces.length === 0 ? React.createElement("p", null, t("noRemoteWorkspaces")) : visibleWorkspaces.map((workspace) => React.createElement(
                          "button",
                          {
                            type: "button",
                            key: workspace.workspaceId,
                            disabled: busy,
                            className: workspaceBackend === "harness" && path === workspace.path ? "isSelected" : "",
                            "aria-pressed": workspaceBackend === "harness" && path === workspace.path,
                            onClick: () => {
                              setWorkspaceBackend("harness"), setCodexWorkspaceId(void 0), setCursorWorkspaceId(void 0), setPath(workspace.path);
                            },
                            onDoubleClick: () => void openWorkspace({ backend: "harness", path: workspace.path })
                          },
                          React.createElement("img", { className: "xcodexRemoteWorkspaceIcon", src: deepSeekWorkspaceIcon, alt: "", "aria-hidden": !0 }),
                          React.createElement("span", null, workspace.title),
                          React.createElement("small", null, workspace.path)
                        )),
                        workspaces.length <= 3 || showAllWorkspaces ? null : React.createElement("button", {
                          type: "button",
                          className: "xcodexRemoteWorkspaceMore",
                          disabled: busy,
                          "aria-controls": workspaceListId,
                          "aria-label": t("showAllWorkspaces"),
                          onClick: () => setShowAllWorkspaces(!0)
                        }, React.createElement("span", { "aria-hidden": !0 }, "\u2026"))
                      )
                    ),
                    codexAvailable ? React.createElement(
                      "section",
                      { className: "xcodexRemoteCodexWorkspaceGroup" },
                      React.createElement(
                        "div",
                        {
                          id: codexWorkspaceHeadingId,
                          className: "xcodexRemoteWorkspaceSourceHeading"
                        },
                        React.createElement(
                          "span",
                          { className: "xcodexRemoteWorkspaceSourceText" },
                          React.createElement("strong", null, t("codexVirtualWorkspace"))
                        ),
                        codexAvailable ? React.createElement("button", {
                          type: "button",
                          className: "xcodexRemoteAddWorkspace",
                          disabled: busy,
                          title: t("addCodexWorkspace"),
                          "aria-label": t("addCodexWorkspace"),
                          onClick: () => startAddingWorkspace("codex")
                        }, React.createElement("svg", {
                          className: "xcodexRemoteAddWorkspaceIcon",
                          viewBox: "0 0 16 16",
                          "aria-hidden": !0,
                          focusable: !1
                        }, React.createElement("path", { d: "M8 3v10M3 8h10", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" }))) : null
                      ),
                      React.createElement("div", {
                        id: codexWorkspaceListId,
                        className: "xcodexRemoteDirectoryList xcodexRemoteCodexWorkspaceList",
                        "aria-labelledby": codexWorkspaceHeadingId
                      }, visibleCodexWorkspaces.length === 0 ? React.createElement("p", null, t("noCodexWorkspaces")) : visibleCodexWorkspaces.map((workspace) => React.createElement(
                        "button",
                        {
                          type: "button",
                          key: workspace.workspaceId,
                          disabled: busy,
                          className: workspaceBackend === "codex" && codexWorkspaceId === workspace.workspaceId ? "isSelected" : "",
                          "aria-pressed": workspaceBackend === "codex" && codexWorkspaceId === workspace.workspaceId,
                          onClick: () => {
                            setWorkspaceBackend("codex"), setCodexWorkspaceId(workspace.workspaceId), setCursorWorkspaceId(void 0), setPath(workspace.path);
                          },
                          onDoubleClick: () => void openWorkspace({
                            backend: "codex",
                            path: workspace.path,
                            workspaceId: workspace.workspaceId
                          })
                        },
                        React.createElement("img", { className: "xcodexRemoteWorkspaceIcon isGpt", src: gptWorkspaceIcon, alt: "", "aria-hidden": !0 }),
                        React.createElement("span", null, workspace.title),
                        React.createElement("small", null, `${workspace.path} \xB7 ${workspace.sessionCount}`)
                      ))),
                      codexWorkspaces.length <= 3 || showAllCodexWorkspaces ? null : React.createElement("button", {
                        type: "button",
                        className: "xcodexRemoteWorkspaceMore",
                        disabled: busy,
                        "aria-controls": codexWorkspaceListId,
                        "aria-label": t("showAllCodexWorkspaces"),
                        onClick: () => setShowAllCodexWorkspaces(!0)
                      }, React.createElement("span", { "aria-hidden": !0 }, "\u2026"))
                    ) : null,
                    cursorAvailable ? React.createElement(
                      "section",
                      { className: "xcodexRemoteCodexWorkspaceGroup" },
                      React.createElement(
                        "div",
                        {
                          id: cursorWorkspaceHeadingId,
                          className: "xcodexRemoteWorkspaceSourceHeading"
                        },
                        React.createElement(
                          "span",
                          { className: "xcodexRemoteWorkspaceSourceText" },
                          React.createElement("strong", null, t("cursorVirtualWorkspace"))
                        ),
                        cursorAvailable ? React.createElement("button", {
                          type: "button",
                          className: "xcodexRemoteAddWorkspace",
                          disabled: busy,
                          title: t("addCursorWorkspace"),
                          "aria-label": t("addCursorWorkspace"),
                          onClick: () => startAddingWorkspace("cursor")
                        }, React.createElement("svg", {
                          className: "xcodexRemoteAddWorkspaceIcon",
                          viewBox: "0 0 16 16",
                          "aria-hidden": !0,
                          focusable: !1
                        }, React.createElement("path", { d: "M8 3v10M3 8h10", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" }))) : null
                      ),
                      React.createElement("div", {
                        id: cursorWorkspaceListId,
                        className: "xcodexRemoteDirectoryList xcodexRemoteCodexWorkspaceList",
                        "aria-labelledby": cursorWorkspaceHeadingId
                      }, visibleCursorWorkspaces.length === 0 ? React.createElement("p", null, t("noCursorWorkspaces")) : visibleCursorWorkspaces.map((workspace) => React.createElement(
                        "button",
                        {
                          type: "button",
                          key: workspace.workspaceId,
                          disabled: busy,
                          className: workspaceBackend === "cursor" && cursorWorkspaceId === workspace.workspaceId ? "isSelected" : "",
                          "aria-pressed": workspaceBackend === "cursor" && cursorWorkspaceId === workspace.workspaceId,
                          onClick: () => {
                            setWorkspaceBackend("cursor"), setCursorWorkspaceId(workspace.workspaceId), setCodexWorkspaceId(void 0), setAntigravityWorkspaceId(void 0), setPiWorkspaceId(void 0), setOpencodeWorkspaceId(void 0), setClaudeWorkspaceId(void 0), setHermesWorkspaceId(void 0), setPath(workspace.path);
                          },
                          onDoubleClick: () => void openWorkspace({
                            backend: "cursor",
                            path: workspace.path,
                            workspaceId: workspace.workspaceId
                          })
                        },
                        React.createElement("img", { className: "xcodexRemoteWorkspaceIcon", src: deepSeekWorkspaceIcon, alt: "", "aria-hidden": !0 }),
                        React.createElement("span", null, workspace.title),
                        React.createElement("small", null, `${workspace.path} \xB7 ${workspace.sessionCount}`)
                      ))),
                      cursorWorkspaces.length <= 3 || showAllCursorWorkspaces ? null : React.createElement("button", {
                        type: "button",
                        className: "xcodexRemoteWorkspaceMore",
                        disabled: busy,
                        "aria-controls": cursorWorkspaceListId,
                        "aria-label": t("showAllCursorWorkspaces"),
                        onClick: () => setShowAllCursorWorkspaces(!0)
                      }, React.createElement("span", { "aria-hidden": !0 }, "\u2026"))
                    ) : null,
                    antigravityAvailable ? React.createElement(
                      "section",
                      { className: "xcodexRemoteCodexWorkspaceGroup" },
                      React.createElement(
                        "div",
                        {
                          id: antigravityWorkspaceHeadingId,
                          className: "xcodexRemoteWorkspaceSourceHeading"
                        },
                        React.createElement(
                          "span",
                          { className: "xcodexRemoteWorkspaceSourceText" },
                          React.createElement("strong", null, t("antigravityVirtualWorkspace"))
                        ),
                        antigravityAvailable ? React.createElement("button", {
                          type: "button",
                          className: "xcodexRemoteAddWorkspace",
                          disabled: busy,
                          title: t("addAntigravityWorkspace"),
                          "aria-label": t("addAntigravityWorkspace"),
                          onClick: () => startAddingWorkspace("antigravity")
                        }, React.createElement("svg", {
                          className: "xcodexRemoteAddWorkspaceIcon",
                          viewBox: "0 0 16 16",
                          "aria-hidden": !0,
                          focusable: !1
                        }, React.createElement("path", { d: "M8 3v10M3 8h10", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" }))) : null
                      ),
                      React.createElement("div", {
                        id: antigravityWorkspaceListId,
                        className: "xcodexRemoteDirectoryList xcodexRemoteCodexWorkspaceList",
                        "aria-labelledby": antigravityWorkspaceHeadingId
                      }, visibleAntigravityWorkspaces.length === 0 ? React.createElement("p", null, t("noAntigravityWorkspaces")) : visibleAntigravityWorkspaces.map((workspace) => React.createElement(
                        "button",
                        {
                          type: "button",
                          key: workspace.workspaceId,
                          disabled: busy,
                          className: workspaceBackend === "antigravity" && antigravityWorkspaceId === workspace.workspaceId ? "isSelected" : "",
                          "aria-pressed": workspaceBackend === "antigravity" && antigravityWorkspaceId === workspace.workspaceId,
                          onClick: () => {
                            setWorkspaceBackend("antigravity"), setAntigravityWorkspaceId(workspace.workspaceId), setPiWorkspaceId(void 0), setOpencodeWorkspaceId(void 0), setClaudeWorkspaceId(void 0), setHermesWorkspaceId(void 0), setCodexWorkspaceId(void 0), setCursorWorkspaceId(void 0), setPath(workspace.path);
                          },
                          onDoubleClick: () => void openWorkspace({
                            backend: "antigravity",
                            path: workspace.path,
                            workspaceId: workspace.workspaceId
                          })
                        },
                        React.createElement("img", { className: "xcodexRemoteWorkspaceIcon", src: deepSeekWorkspaceIcon, alt: "", "aria-hidden": !0 }),
                        React.createElement("span", null, workspace.title),
                        React.createElement("small", null, `${workspace.path} \xB7 ${workspace.sessionCount}`)
                      ))),
                      antigravityWorkspaces.length <= 3 || showAllAntigravityWorkspaces ? null : React.createElement("button", {
                        type: "button",
                        className: "xcodexRemoteWorkspaceMore",
                        disabled: busy,
                        "aria-controls": antigravityWorkspaceListId,
                        "aria-label": t("showAllAntigravityWorkspaces"),
                        onClick: () => setShowAllAntigravityWorkspaces(!0)
                      }, React.createElement("span", { "aria-hidden": !0 }, "\u2026"))
                    ) : null,
                    piAvailable ? React.createElement(
                      "section",
                      { className: "xcodexRemoteCodexWorkspaceGroup" },
                      React.createElement(
                        "div",
                        {
                          id: piWorkspaceHeadingId,
                          className: "xcodexRemoteWorkspaceSourceHeading"
                        },
                        React.createElement(
                          "span",
                          { className: "xcodexRemoteWorkspaceSourceText" },
                          React.createElement("strong", null, t("piVirtualWorkspace"))
                        ),
                        piAvailable ? React.createElement("button", {
                          type: "button",
                          className: "xcodexRemoteAddWorkspace",
                          disabled: busy,
                          title: t("addPiWorkspace"),
                          "aria-label": t("addPiWorkspace"),
                          onClick: () => startAddingWorkspace("pi")
                        }, React.createElement("svg", {
                          className: "xcodexRemoteAddWorkspaceIcon",
                          viewBox: "0 0 16 16",
                          "aria-hidden": !0,
                          focusable: !1
                        }, React.createElement("path", { d: "M8 3v10M3 8h10", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" }))) : null
                      ),
                      React.createElement("div", {
                        id: piWorkspaceListId,
                        className: "xcodexRemoteDirectoryList xcodexRemoteCodexWorkspaceList",
                        "aria-labelledby": piWorkspaceHeadingId
                      }, visiblePiWorkspaces.length === 0 ? React.createElement("p", null, t("noPiWorkspaces")) : visiblePiWorkspaces.map((workspace) => React.createElement(
                        "button",
                        {
                          type: "button",
                          key: workspace.workspaceId,
                          disabled: busy,
                          className: workspaceBackend === "pi" && piWorkspaceId === workspace.workspaceId ? "isSelected" : "",
                          "aria-pressed": workspaceBackend === "pi" && piWorkspaceId === workspace.workspaceId,
                          onClick: () => {
                            setWorkspaceBackend("pi"), setPiWorkspaceId(workspace.workspaceId), setAntigravityWorkspaceId(void 0), setCodexWorkspaceId(void 0), setCursorWorkspaceId(void 0), setPath(workspace.path);
                          },
                          onDoubleClick: () => void openWorkspace({
                            backend: "pi",
                            path: workspace.path,
                            workspaceId: workspace.workspaceId
                          })
                        },
                        React.createElement("img", { className: "xcodexRemoteWorkspaceIcon", src: deepSeekWorkspaceIcon, alt: "", "aria-hidden": !0 }),
                        React.createElement("span", null, workspace.title),
                        React.createElement("small", null, `${workspace.path} \xB7 ${workspace.sessionCount}`)
                      ))),
                      piWorkspaces.length <= 3 || showAllPiWorkspaces ? null : React.createElement("button", {
                        type: "button",
                        className: "xcodexRemoteWorkspaceMore",
                        disabled: busy,
                        "aria-controls": piWorkspaceListId,
                        "aria-label": t("showAllPiWorkspaces"),
                        onClick: () => setShowAllPiWorkspaces(!0)
                      }, React.createElement("span", { "aria-hidden": !0 }, "\u2026"))
                    ) : null,
                    opencodeAvailable ? React.createElement(
                      "section",
                      { className: "xcodexRemoteCodexWorkspaceGroup" },
                      React.createElement(
                        "div",
                        {
                          id: opencodeWorkspaceHeadingId,
                          className: "xcodexRemoteWorkspaceSourceHeading"
                        },
                        React.createElement("span", { className: "xcodexRemoteWorkspaceSourceText" }, React.createElement("strong", null, t("opencodeVirtualWorkspace"))),
                        React.createElement("button", {
                          type: "button",
                          className: "xcodexRemoteAddWorkspace",
                          disabled: busy,
                          title: t("addOpencodeWorkspace"),
                          "aria-label": t("addOpencodeWorkspace"),
                          onClick: () => startAddingWorkspace("opencode")
                        }, React.createElement("svg", {
                          className: "xcodexRemoteAddWorkspaceIcon",
                          viewBox: "0 0 16 16",
                          "aria-hidden": !0,
                          focusable: !1
                        }, React.createElement("path", { d: "M8 3v10M3 8h10", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" })))
                      ),
                      React.createElement("div", {
                        id: opencodeWorkspaceListId,
                        className: "xcodexRemoteDirectoryList xcodexRemoteCodexWorkspaceList",
                        "aria-labelledby": opencodeWorkspaceHeadingId
                      }, visibleOpencodeWorkspaces.length === 0 ? React.createElement("p", null, t("noOpencodeWorkspaces")) : visibleOpencodeWorkspaces.map((workspace) => React.createElement(
                        "button",
                        {
                          type: "button",
                          key: workspace.workspaceId,
                          disabled: busy,
                          className: workspaceBackend === "opencode" && opencodeWorkspaceId === workspace.workspaceId ? "isSelected" : "",
                          "aria-pressed": workspaceBackend === "opencode" && opencodeWorkspaceId === workspace.workspaceId,
                          onClick: () => {
                            setWorkspaceBackend("opencode"), setOpencodeWorkspaceId(workspace.workspaceId), setPiWorkspaceId(void 0), setClaudeWorkspaceId(void 0), setHermesWorkspaceId(void 0), setAntigravityWorkspaceId(void 0), setCodexWorkspaceId(void 0), setCursorWorkspaceId(void 0), setPath(workspace.path);
                          },
                          onDoubleClick: () => void openWorkspace({
                            backend: "opencode",
                            path: workspace.path,
                            workspaceId: workspace.workspaceId
                          })
                        },
                        React.createElement("img", { className: "xcodexRemoteWorkspaceIcon", src: deepSeekWorkspaceIcon, alt: "", "aria-hidden": !0 }),
                        React.createElement("span", null, workspace.title),
                        React.createElement("small", null, `${workspace.path} \xB7 ${workspace.sessionCount}`)
                      ))),
                      opencodeWorkspaces.length <= 3 || showAllOpencodeWorkspaces ? null : React.createElement("button", {
                        type: "button",
                        className: "xcodexRemoteWorkspaceMore",
                        disabled: busy,
                        "aria-controls": opencodeWorkspaceListId,
                        "aria-label": t("showAllOpencodeWorkspaces"),
                        onClick: () => setShowAllOpencodeWorkspaces(!0)
                      }, React.createElement("span", { "aria-hidden": !0 }, "\u2026"))
                    ) : null,
                    hermesAvailable ? React.createElement(
                      "section",
                      { className: "xcodexRemoteCodexWorkspaceGroup" },
                      React.createElement(
                        "div",
                        {
                          id: hermesWorkspaceHeadingId,
                          className: "xcodexRemoteWorkspaceSourceHeading"
                        },
                        React.createElement("span", { className: "xcodexRemoteWorkspaceSourceText" }, React.createElement("strong", null, t("hermesVirtualWorkspace"))),
                        React.createElement("button", {
                          type: "button",
                          className: "xcodexRemoteAddWorkspace",
                          disabled: busy,
                          title: t("addHermesWorkspace"),
                          "aria-label": t("addHermesWorkspace"),
                          onClick: () => startAddingWorkspace("hermes")
                        }, React.createElement("svg", {
                          className: "xcodexRemoteAddWorkspaceIcon",
                          viewBox: "0 0 16 16",
                          "aria-hidden": !0,
                          focusable: !1
                        }, React.createElement("path", { d: "M8 3v10M3 8h10", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" })))
                      ),
                      React.createElement("div", {
                        id: hermesWorkspaceListId,
                        className: "xcodexRemoteDirectoryList xcodexRemoteCodexWorkspaceList",
                        "aria-labelledby": hermesWorkspaceHeadingId
                      }, visibleHermesWorkspaces.length === 0 ? React.createElement("p", null, t("noHermesWorkspaces")) : visibleHermesWorkspaces.map((workspace) => React.createElement(
                        "button",
                        {
                          type: "button",
                          key: workspace.workspaceId,
                          disabled: busy,
                          className: workspaceBackend === "hermes" && hermesWorkspaceId === workspace.workspaceId ? "isSelected" : "",
                          "aria-pressed": workspaceBackend === "hermes" && hermesWorkspaceId === workspace.workspaceId,
                          onClick: () => {
                            setWorkspaceBackend("hermes"), setClaudeWorkspaceId(void 0), setHermesWorkspaceId(workspace.workspaceId), setPiWorkspaceId(void 0), setOpencodeWorkspaceId(void 0), setAntigravityWorkspaceId(void 0), setCodexWorkspaceId(void 0), setCursorWorkspaceId(void 0), setPath(workspace.path);
                          },
                          onDoubleClick: () => void openWorkspace({
                            backend: "hermes",
                            path: workspace.path,
                            workspaceId: workspace.workspaceId
                          })
                        },
                        React.createElement("img", { className: "xcodexRemoteWorkspaceIcon", src: deepSeekWorkspaceIcon, alt: "", "aria-hidden": !0 }),
                        React.createElement("span", null, workspace.title),
                        React.createElement("small", null, `${workspace.path} \xB7 ${workspace.sessionCount}`)
                      ))),
                      hermesWorkspaces.length <= 3 || showAllHermesWorkspaces ? null : React.createElement("button", {
                        type: "button",
                        className: "xcodexRemoteWorkspaceMore",
                        disabled: busy,
                        "aria-controls": hermesWorkspaceListId,
                        "aria-label": t("showAllHermesWorkspaces"),
                        onClick: () => setShowAllHermesWorkspaces(!0)
                      }, React.createElement("span", { "aria-hidden": !0 }, "\u2026"))
                    ) : null,
                    claudeAvailable ? React.createElement(
                      "section",
                      { className: "xcodexRemoteCodexWorkspaceGroup" },
                      React.createElement(
                        "div",
                        {
                          id: claudeWorkspaceHeadingId,
                          className: "xcodexRemoteWorkspaceSourceHeading"
                        },
                        React.createElement("span", { className: "xcodexRemoteWorkspaceSourceText" }, React.createElement("strong", null, t("claudeVirtualWorkspace"))),
                        React.createElement("button", {
                          type: "button",
                          className: "xcodexRemoteAddWorkspace",
                          disabled: busy,
                          title: t("addClaudeWorkspace"),
                          "aria-label": t("addClaudeWorkspace"),
                          onClick: () => startAddingWorkspace("claude")
                        }, React.createElement("svg", {
                          className: "xcodexRemoteAddWorkspaceIcon",
                          viewBox: "0 0 16 16",
                          "aria-hidden": !0,
                          focusable: !1
                        }, React.createElement("path", { d: "M8 3v10M3 8h10", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" })))
                      ),
                      React.createElement("div", {
                        id: claudeWorkspaceListId,
                        className: "xcodexRemoteDirectoryList xcodexRemoteCodexWorkspaceList",
                        "aria-labelledby": claudeWorkspaceHeadingId
                      }, visibleClaudeWorkspaces.length === 0 ? React.createElement("p", null, t("noClaudeWorkspaces")) : visibleClaudeWorkspaces.map((workspace) => React.createElement(
                        "button",
                        {
                          type: "button",
                          key: workspace.workspaceId,
                          disabled: busy,
                          className: workspaceBackend === "claude" && claudeWorkspaceId === workspace.workspaceId ? "isSelected" : "",
                          "aria-pressed": workspaceBackend === "claude" && claudeWorkspaceId === workspace.workspaceId,
                          onClick: () => {
                            setWorkspaceBackend("claude"), setClaudeWorkspaceId(workspace.workspaceId), setHermesWorkspaceId(void 0), setPiWorkspaceId(void 0), setOpencodeWorkspaceId(void 0), setAntigravityWorkspaceId(void 0), setCodexWorkspaceId(void 0), setCursorWorkspaceId(void 0), setPath(workspace.path);
                          },
                          onDoubleClick: () => void openWorkspace({
                            backend: "claude",
                            path: workspace.path,
                            workspaceId: workspace.workspaceId
                          })
                        },
                        React.createElement("img", { className: "xcodexRemoteWorkspaceIcon", src: deepSeekWorkspaceIcon, alt: "", "aria-hidden": !0 }),
                        React.createElement("span", null, workspace.title),
                        React.createElement("small", null, `${workspace.path} \xB7 ${workspace.sessionCount}`)
                      ))),
                      claudeWorkspaces.length <= 3 || showAllClaudeWorkspaces ? null : React.createElement("button", {
                        type: "button",
                        className: "xcodexRemoteWorkspaceMore",
                        disabled: busy,
                        "aria-controls": claudeWorkspaceListId,
                        "aria-label": t("showAllClaudeWorkspaces"),
                        onClick: () => setShowAllClaudeWorkspaces(!0)
                      }, React.createElement("span", { "aria-hidden": !0 }, "\u2026"))
                    ) : null
                  ),
                  React.createElement(
                    "footer",
                    { className: "xcodexRemoteOpenBar" },
                    React.createElement("div", null, React.createElement("span", null, t("currentDirectory")), React.createElement("strong", null, path || "\u2014")),
                    React.createElement("button", {
                      type: "button",
                      disabled: busy || path.trim() === "" || !addingWorkspace && workspaceBackend === "codex" && codexWorkspaceId === void 0 || !addingWorkspace && workspaceBackend === "cursor" && cursorWorkspaceId === void 0 && path === "" || !addingWorkspace && workspaceBackend === "antigravity" && antigravityWorkspaceId === void 0 && path === "" || !addingWorkspace && workspaceBackend === "pi" && piWorkspaceId === void 0 && path === "" || !addingWorkspace && workspaceBackend === "opencode" && opencodeWorkspaceId === void 0 && path === "" || !addingWorkspace && workspaceBackend === "claude" && claudeWorkspaceId === void 0 && path === "" || !addingWorkspace && workspaceBackend === "hermes" && hermesWorkspaceId === void 0 && path === "",
                      onClick: () => void openWorkspace()
                    }, t(busy ? "openingWorkspace" : addingWorkspace ? "confirmAddWorkspace" : "openWorkspace"))
                  )
                )
              )
            ),
            notice === void 0 ? null : React.createElement("p", { className: "xcodexRemoteNotice", role: "status" }, notice),
            error === void 0 || serverUnavailable && error === t("serverUnavailableError") ? null : React.createElement("p", { className: "xcodexRemoteError", role: "alert" }, error)
          )
        ))) : null
      );
    }
    return RemoteWorkspaceAction;
  }

  // packages/plugin/src/control-route.ts
  var CONTROL_RPC_PREFIX = "/xcodex-remote", STATUS_STREAM_ENDPOINT = "status.events", STATUS_STREAM_PATH = `${CONTROL_RPC_PREFIX}/${STATUS_STREAM_ENDPOINT}`;

  // packages/plugin/src/plugin-route-client.ts
  var PluginRouteFailure = class extends Error {
    constructor(code, message, details = {}) {
      super(message);
      this.code = code;
      this.details = details;
    }
  }, KNOWN_ERROR_NAMES = /* @__PURE__ */ new Set([
    "TimeoutError",
    "TypeError",
    "RangeError",
    "SyntaxError",
    "ReferenceError",
    "URIError",
    "EvalError",
    "Error",
    "AbortError",
    "DOMException"
  ]);
  function sanitizeErrorName(error) {
    if (typeof error == "object" && error !== null && "name" in error) {
      let name = error.name;
      if (typeof name == "string" && KNOWN_ERROR_NAMES.has(name)) return name;
    }
    return "Error";
  }
  function isTimeoutError(error) {
    for (let current = error, depth = 0; current != null && depth < 4; depth++) {
      if (typeof current != "object") return !1;
      let candidate = current;
      if (candidate.name === "TimeoutError" || candidate.code === "UND_ERR_CONNECT_TIMEOUT" || candidate.code === "ETIMEDOUT") return !0;
      current = candidate.cause;
    }
    return !1;
  }
  function isAbortFailure(error, signal) {
    return signal?.aborted === !0 ? !0 : typeof error == "object" && error !== null && error.name === "AbortError";
  }
  function createPluginRouteFetch(original, baseUrl, options = {}) {
    let routeUrl = new URL("api/bot", baseUrl), nextRpcId = 0, control = async (method, payload, signal) => {
      let rpcId = `plugin-route-${++nextRpcId}`, response;
      try {
        response = await original(new URL(`${CONTROL_RPC_PREFIX.slice(1)}/${method}`, baseUrl), {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ type: "client-request", rpcId, method, payload }),
          signal
        });
      } catch (error) {
        throw isAbortFailure(error, signal) || isTimeoutError(error) ? error : new PluginRouteFailure("remote-plugin/control-unavailable", "The local Remote control request failed. Reload the Remote plugin.", {
          stage: "transport",
          method,
          errorName: sanitizeErrorName(error)
        });
      }
      if (!response.ok)
        throw new PluginRouteFailure("remote-plugin/control-unavailable", `The local Remote control request failed (HTTP ${response.status}). Reload the Remote plugin.`, {
          stage: "transport",
          method,
          httpStatus: response.status
        });
      let envelope = await response.json();
      if (!isRecord(envelope) || envelope.type !== "server-response" || envelope.rpcId !== rpcId || !isRecord(envelope.result))
        throw new PluginRouteFailure("remote-plugin/control-invalid", "The local Remote control response is invalid. Reload the Remote plugin.");
      if (envelope.result.ok !== !0) {
        let error = isRecord(envelope.result.error) ? envelope.result.error : void 0, code = (isRecord(error?.details) ? error.details : void 0)?.remoteCode ?? error?.code;
        throw code === "FEATURE_NOT_SUPPORTED" || code === "METHOD_NOT_FOUND" ? new PluginRouteFailure("remote-plugin/host-unsupported", "The selected Host does not support plugin route forwarding. Update and reload Remote on the Host, then reconnect.") : code === "REMOTE_NOT_CONNECTED" || code === "TRANSPORT_CLOSED" ? new PluginRouteFailure("remote-plugin/disconnected", "The Remote Host is disconnected. Reconnect to load DS Bot.") : code === "INVALID_MESSAGE" ? new PluginRouteFailure("remote-plugin/operation-not-allowed", "This DS Bot operation is not allowed over Remote. Use the Host locally.") : new PluginRouteFailure("remote-plugin/control-rejected", "The Remote plugin route request was rejected by the control channel.");
      }
      return envelope.result.value;
    };
    return async (input, init) => {
      let requestUrl = new URL(input instanceof Request ? input.url : String(input), baseUrl);
      if ((init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase() !== "POST" || requestUrl.href !== routeUrl.href) return original(input, init);
      let lifetime = (init?.signal !== void 0 ? init.signal ?? void 0 : input instanceof Request ? input.signal : void 0) ?? AbortSignal.timeout(45e3);
      try {
        lifetime.throwIfAborted();
        let status, probeTimeout = AbortSignal.timeout(1e4), probeSignal = AbortSignal.any([lifetime, probeTimeout]);
        try {
          status = await control("status", {}, probeSignal);
        } catch (error) {
          throw error instanceof PluginRouteFailure ? error : (lifetime.throwIfAborted(), probeTimeout.aborted ? new PluginRouteFailure("remote-plugin/control-timeout", "The local Remote control probe timed out. Reload the Remote plugin.", {
            stage: "status",
            timeoutMs: 1e4,
            errorName: sanitizeErrorName(error)
          }) : isTimeoutError(error) ? new PluginRouteFailure("remote-plugin/control-timeout", "The local Remote control request timed out. Reload the Remote plugin.", {
            stage: "transport",
            method: "status",
            errorName: sanitizeErrorName(error)
          }) : error);
        }
        if (lifetime.throwIfAborted(), !isRecord(status)) throw new PluginRouteFailure("remote-plugin/authority-unavailable", "The Remote plugin route authority is unavailable.");
        if (status.mode === "local") return original(input, init);
        if (status.mode !== "remote") throw new PluginRouteFailure("remote-plugin/authority-unavailable", "The Remote plugin route authority is unavailable.");
        if (status.connected !== !0) throw new PluginRouteFailure("remote-plugin/disconnected", "The Remote Host is disconnected. Reconnect to load DS Bot.");
        if (!isRecord(status.remoteFeatures) || status.remoteFeatures.pluginRoute !== !0) throw new PluginRouteFailure("remote-plugin/host-unsupported", "The selected Host does not support plugin route forwarding. Update and reload Remote on the Host, then reconnect.");
        if (status.backend !== void 0 && status.backend !== "harness") throw new PluginRouteFailure("remote-plugin/backend-unsupported", "DS Bot requires the Remote Harness catalog. Select a Harness workspace on this Host.");
        let body = await (input instanceof Request ? new Request(input, init) : new Request(requestUrl, init)).clone().json().catch((error) => {
          throw new PluginRouteFailure("remote-plugin/route-request-invalid", "The plugin route body must be a JSON object.", {
            stage: "request-body",
            errorName: sanitizeErrorName(error)
          });
        });
        if (!isRecord(body))
          throw new PluginRouteFailure("remote-plugin/route-request-invalid", "The plugin route body must be a JSON object.", { stage: "request-body" });
        let result = await control("plugin.route", { route: "api/bot", body }, lifetime);
        if (!isRecord(result) || !Number.isInteger(result.status) || result.status < 200 || result.status > 599)
          throw new PluginRouteFailure("remote-plugin/route-response-invalid", "The plugin route response is invalid.", { stage: "response-structure" });
        let statusCode = result.status;
        if (statusCode === 404) throw new PluginRouteFailure("remote-plugin/bot-not-loaded", "The Host has no DS Bot route. Enable ds-bot in the same DSH instance/profile as the connected Host.");
        if (statusCode === 503) throw new PluginRouteFailure("remote-plugin/host-carrier-unavailable", "The Host plugin route carrier is unavailable. Update and reload Remote on the Host.");
        if (statusCode >= 200 && statusCode < 300 && options.beforeResponse !== void 0)
          try {
            await waitWithSignal(options.beforeResponse(status, body, result.json, lifetime), lifetime);
          } catch {
            throw lifetime.throwIfAborted(), new PluginRouteFailure("remote-plugin/catalog-unavailable", "The Remote Harness Session catalog is not ready. Reconnect before loading DS Bot.");
          }
        return lifetime.throwIfAborted(), new Response([204, 205, 304].includes(statusCode) ? null : JSON.stringify(result.json ?? null), {
          status: statusCode,
          headers: { "content-type": "application/json" }
        });
      } catch (error) {
        lifetime.throwIfAborted();
        let failure = error instanceof PluginRouteFailure ? error : isTimeoutError(error) ? new PluginRouteFailure("remote-plugin/control-timeout", "The Remote plugin route request timed out. Reload the Remote plugin.", {
          stage: "route",
          errorName: sanitizeErrorName(error)
        }) : new PluginRouteFailure("remote-plugin/unavailable", "The Remote plugin route is unavailable.", {
          errorName: sanitizeErrorName(error)
        });
        return new Response(JSON.stringify({
          ok: !1,
          error: {
            code: failure.code,
            message: failure.message,
            details: failure.details
          }
        }), { status: 200, headers: { "content-type": "application/json" } });
      }
    };
  }
  function createPluginRouteCatalogGuard(readSessions) {
    return async (_status, body, json, signal) => {
      if (!isRecord(json) || json.ok !== !0 || !isRecord(json.value)) return;
      let required = botSessionIds(body.endpoint, json.value);
      if (required.size === 0) return;
      let sessions = await readSessions(), containsSessions = () => {
        let snapshot = sessions.list.getSnapshot(), known = new Set(snapshot.ids);
        return snapshot.phase === "ready" && [...required].every((id) => known.has(id));
      };
      for (let attempt = 0; attempt < 2; attempt++) {
        if (signal.throwIfAborted(), containsSessions()) return;
        if (sessions.refresh === void 0) break;
        await sessions.refresh();
      }
      if (signal.throwIfAborted(), !containsSessions()) throw new Error("The Remote Session catalog does not contain the published Sessions.");
    };
  }
  function botSessionIds(endpoint, value) {
    let ids = /* @__PURE__ */ new Set(), add = (id) => {
      if (id != null) {
        if (typeof id != "string" || id.length === 0) throw new Error("Invalid Bot Session identity.");
        ids.add(id);
      }
    }, addArray = (input) => {
      if (input !== void 0) {
        if (!Array.isArray(input)) throw new Error("Invalid Bot Session identities.");
        input.forEach(add);
      }
    }, bot = (input) => {
      if (!isRecord(input)) throw new Error("Invalid Bot catalog entry.");
      add(input.id), add(input.sessionId), addArray(input.parts), Array.isArray(input.segments) && input.segments.forEach((segment) => {
        if (!isRecord(segment)) throw new Error("Invalid Bot Session segment.");
        add(segment.sessionId);
      });
    }, room = (input) => {
      if (!isRecord(input)) throw new Error("Invalid Bot room entry.");
      add(input.id), add(input.sessionId), addArray(input.ownParts), addArray(input.parts), isRecord(input.sessions) && Object.values(input.sessions).forEach(add);
    }, agent = (input) => {
      if (!isRecord(input)) throw new Error("Invalid Bot agent entry.");
      addArray(input.sessions);
    }, roster = () => {
      for (let [key, visit] of [["bots", bot], ["rooms", room], ["agents", agent]])
        if (value[key] !== void 0) {
          if (!Array.isArray(value[key])) throw new Error("Invalid Bot roster.");
          value[key].forEach(visit);
        }
    };
    switch (endpoint) {
      case "state":
      case "delete-bot":
      case "delete-room":
      case "set-main":
      case "remove-agent":
      case "goal-draft":
      case "goal-control":
        roster();
        break;
      case "create-bot":
      case "duplicate-bot":
      case "update-bot":
        bot(value);
        break;
      case "create-room":
        room(value);
        break;
      case "update-room":
        room(value.room);
        break;
      case "add-agent":
        agent(value);
        break;
      case "agent-session":
      case "agent-adopt":
        add(value.sessionId);
        break;
      case "set-flags":
        Array.isArray(value.sessions) ? agent(value) : Array.isArray(value.members) ? room(value) : bot(value);
        break;
    }
    return ids;
  }
  function waitWithSignal(pending, signal) {
    return new Promise((resolve, reject) => {
      let onAbort = () => reject(signal.reason);
      signal.addEventListener("abort", onAbort, { once: !0 }), signal.aborted && onAbort(), pending.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
    });
  }
  function isRecord(value) {
    return typeof value == "object" && value !== null && !Array.isArray(value);
  }

  // packages/plugin/src/remote-file-content-provider.ts
  function shouldUseRemoteFileViewer(status) {
    return status.mode === "remote" && status.remoteFeatures?.fileViewer === !0;
  }
  var REMOTE_FILE_SAVE_AS_MAX_BYTES = 100 * 1024 * 1024, REMOTE_FILE_FAST_SAVE_AS_MAX_BYTES = 1024 * 1024 * 1024;
  function shouldAllowRemoteFileSaveAs(status) {
    return shouldUseRemoteFileViewer(status) && (status.transport === "LAN" || status.transport === "P2P" || status.transport === "TURN");
  }
  function remoteFileSaveAsMaxBytes(status) {
    return status.transport === "LAN" || status.transport === "P2P" ? REMOTE_FILE_FAST_SAVE_AS_MAX_BYTES : REMOTE_FILE_SAVE_AS_MAX_BYTES;
  }
  function createRemoteFileContentProvider(call, options = {}) {
    return {
      id: "xcodex-remote-files",
      priority: 1e4,
      supports: () => !0,
      saveAsAllowed: () => ({
        allowed: currentSaveAsAllowed(options.saveAsAllowed),
        maxBytes: currentSaveAsMaxBytes(options.saveAsMaxBytes)
      }),
      async stat(locator, signal) {
        let value = await call("fileviewer.stat", { path: locator }, signal);
        if (value.exists)
          return {
            name: value.name,
            size: value.isDirectory ? 0 : value.size,
            mime: value.mime,
            mtimeMs: value.mtimeMs,
            isDirectory: value.isDirectory
          };
      },
      async read(locator, request) {
        if (!Number.isInteger(request.offset) || request.offset < 0) throw new Error("A non-negative integer offset is required.");
        if (!Number.isInteger(request.length) || request.length <= 0) throw new Error("A positive integer length is required.");
        let chunks = [], received = 0;
        for (; received < request.length; ) {
          request.signal.throwIfAborted();
          let length = Math.min(524288, request.length - received), offset = request.offset + received, range = await call("fileviewer.readRange", { path: locator, offset, length }, request.signal);
          if (range.offset !== offset) throw new Error("The Remote Host returned a mismatched file range.");
          let bytes = decodeBase64(range.data);
          if (bytes.byteLength > length) throw new Error("The Remote Host returned more file bytes than requested.");
          if (chunks.push(bytes), received += bytes.byteLength, range.eof || bytes.byteLength === 0) break;
        }
        let merged = new Uint8Array(received), cursor = 0;
        for (let chunk of chunks)
          merged.set(chunk, cursor), cursor += chunk.byteLength;
        return merged;
      },
      async list(locator, signal) {
        return (await call("fileviewer.list", { path: locator }, signal)).entries.map((entry) => ({
          locator: entry.path,
          name: entry.name,
          size: entry.isDirectory ? 0 : entry.size ?? 0,
          mtimeMs: entry.mtimeMs,
          isDirectory: entry.isDirectory
        }));
      }
    };
  }
  function currentSaveAsAllowed(value) {
    return typeof value == "function" ? value() : value === !0;
  }
  function currentSaveAsMaxBytes(value) {
    return typeof value == "function" ? value() : value ?? REMOTE_FILE_SAVE_AS_MAX_BYTES;
  }
  function decodeBase64(value) {
    let binary = atob(value), bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
  }

  // packages/plugin/src/status-stream.ts
  function parseStatus(data) {
    if (typeof data == "string")
      try {
        let parsed = JSON.parse(data);
        return parsed === null || typeof parsed != "object" ? void 0 : parsed;
      } catch {
        return;
      }
  }
  function createStatusFeed(options) {
    let listeners = /* @__PURE__ */ new Set(), pollIntervalMs = options.pollIntervalMs ?? 1500, openTimeoutMs = options.openTimeoutMs ?? 4e3, createSource = options.createSource ?? ((url) => new EventSource(url)), status, source, openTimer, pollTimer, publish = (next) => {
      status = next;
      for (let listener of [...listeners]) listener(next);
    }, teardown = () => {
      openTimer !== void 0 && (clearTimeout(openTimer), openTimer = void 0), pollTimer !== void 0 && (clearInterval(pollTimer), pollTimer = void 0), source?.close(), source = void 0;
    }, poll = () => {
      options.readStatus().then((next) => {
        pollTimer !== void 0 && publish(next);
      }).catch(() => {
      });
    }, fallbackToPolling = (reason2) => {
      pollTimer !== void 0 || listeners.size === 0 || (openTimer !== void 0 && (clearTimeout(openTimer), openTimer = void 0), source?.close(), source = void 0, options.onFallback?.(reason2), poll(), pollTimer = setInterval(poll, pollIntervalMs));
    }, openStream = () => {
      let opened;
      try {
        opened = createSource(options.url);
      } catch {
        fallbackToPolling("unsupported");
        return;
      }
      source = opened;
      let received = !1;
      openTimer = setTimeout(() => {
        received || fallbackToPolling("silent");
      }, openTimeoutMs), opened.onmessage = (event) => {
        received = !0, openTimer !== void 0 && (clearTimeout(openTimer), openTimer = void 0);
        let next = parseStatus(event.data);
        next !== void 0 && publish(next);
      }, opened.onerror = () => {
        opened.readyState === 2 && fallbackToPolling("unavailable");
      };
    };
    return {
      getSnapshot: () => status,
      subscribe: (listener) => (listeners.add(listener), status !== void 0 && listener(status), listeners.size === 1 && openStream(), () => {
        listeners.delete(listener), listeners.size === 0 && teardown();
      }),
      close: () => {
        listeners.clear(), teardown();
      }
    };
  }

  // packages/plugin/src/client-recovery.ts
  function subscribeRemoteRecovery(feed, reconnect) {
    let previous;
    return feed.subscribe((status) => {
      let recovered = status.mode === "remote" && status.connected === !0 && previous?.mode === "remote" && previous.target?.deviceId === status.target?.deviceId && status.recoveryGeneration !== void 0 && status.recoveryGeneration !== previous.recoveryGeneration;
      previous = status, recovered && reconnect();
    });
  }

  // packages/plugin/src/client.ts
  var clientModuleId = "xagent", controlRouteBackoffStepsMs = [1e3, 2e3, 5e3, 1e4, 3e4], ControlRouteUnavailableError = class extends Error {
    constructor(message) {
      super(message), this.name = "ControlRouteUnavailableError";
    }
  }, originalPluginFetch = window.fetch, readyPluginSessions, pluginSessions = new Promise((resolve) => {
    readyPluginSessions = resolve;
  }), pluginRouteFetch = typeof originalPluginFetch == "function" && typeof document < "u" ? createPluginRouteFetch(originalPluginFetch.bind(window), document.baseURI, {
    beforeResponse: createPluginRouteCatalogGuard(() => pluginSessions)
  }) : void 0;
  pluginRouteFetch !== void 0 && (window.fetch = pluginRouteFetch);
  function controlRouteUnavailableStatus() {
    return {
      mode: "local",
      available: !1,
      controlUnavailable: !0,
      connected: !1,
      transport: "Disconnected",
      remoteFeatures: { commandList: !1, fileViewer: !1, terminal: !1, codex: !1, pluginRoute: !1, cursor: !1, antigravity: !1, pi: !1, opencode: !1 },
      hostAuthorizationAvailable: !1
    };
  }
  window.__ModuleLoader__.load({
    id: clientModuleId,
    factory: (require2) => {
      let module = { exports: {} }, React = require2("react"), portal = (() => {
        try {
          let reactDom = require2("react-dom");
          return typeof reactDom.createPortal == "function" ? reactDom.createPortal.bind(reactDom) : void 0;
        } catch {
          return;
        }
      })(), BrowserLogin = createBrowserLogin(React), RemotePluginOptions = createRemotePluginOptions(React);
      function RemotePluginSettingsAction(props) {
        if (!["xagent", "xcodex-remote"].includes(pluginSubjectPackageName(props.subject) ?? "")) return null;
        let label = props.t("openPluginSettings");
        return React.createElement("button", {
          type: "button",
          className: "xcodexRemoteDetailSettingsAction",
          "aria-label": label,
          onClick: (event) => {
            (event.currentTarget?.closest("[data-plugin-detail],[data-plugin-row-detail]") ?? document).querySelector("[data-xcodex-remote-settings]")?.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        }, label);
      }
      let RemoteWorkspaceAction = createRemoteWorkspaceAction(React, portal), RemoteProgressView = createRemoteProgressView(React), RemoteSessionHeaderAction = createRemoteSessionHeaderAction(React, portal), openHarnessSettings;
      function RemoteSettingsLauncher(props) {
        return openHarnessSettings = props.openSettings, null;
      }
      let inject = [
        "connection",
        "slots",
        "locale",
        "workspaces",
        "sessions"
      ];
      function RemoteModeAction(props) {
        let { t } = props, [open, setOpen] = React.useState(!1), [status, setStatus] = React.useState(void 0), [devices, setDevices] = React.useState([]), [hostRegistrationCode, setHostRegistrationCode] = React.useState(""), [email, setEmail] = React.useState(""), [password, setPassword] = React.useState(""), [busy, setBusy] = React.useState(!1), [progress, setProgress] = React.useState(void 0), progressRun = React.useRef(0), [error, setError] = React.useState(void 0), [supported, setSupported] = React.useState(!0), refresh = async () => {
          let [nextStatus, nextDevices] = await Promise.all([
            props.control("status"),
            props.control("devices").catch(() => [])
          ]);
          setStatus(nextStatus), setDevices(nextDevices);
        }, refreshStatus = async () => {
          setStatus(await props.control("status"));
        };
        React.useEffect(() => {
          refresh().catch((reason2) => {
            setError(messageOf(reason2, t)), setSupported(!1);
          });
        }, []), React.useEffect(() => {
          if (open)
            return props.statusFeed.subscribe(setStatus);
        }, [open]);
        let switchMode = async (mode, targetDeviceId) => {
          setBusy(!0), setError(void 0);
          try {
            let action = () => props.control("mode.set", { mode, ...targetDeviceId === void 0 ? {} : { targetDeviceId } });
            setStatus(mode === "remote" && targetDeviceId !== void 0 ? await runConnectHostProgress(
              status?.preferredTransports,
              targetDeviceId,
              props.control,
              { label: "remoteProgressSwitchingWorkspace", detail: "remoteProgressSwitchingWorkspaceDetail" },
              setProgress,
              progressRun,
              action,
              connectedProgress
            ) : await action()), window.location.reload();
          } catch (reason2) {
            setError(messageOf(reason2, t)), setBusy(!1);
          }
        }, loginHost = async () => {
          if (!(email.trim() === "" || password === "")) {
            setBusy(!0), setError(void 0);
            try {
              await props.control("host.account.login", { email: email.trim(), password }), await refreshStatus();
            } catch (reason2) {
              setError(messageOf(reason2, t));
            } finally {
              setPassword(""), setBusy(!1);
            }
          }
        }, registerHostWithCode = async () => {
          if (hostRegistrationCode.trim() !== "") {
            setBusy(!0), setError(void 0);
            try {
              await props.control("host.registration-code.submit", { code: hostRegistrationCode.trim() }), setHostRegistrationCode(""), await refreshStatus();
            } catch (reason2) {
              setError(messageOf(reason2, t));
            } finally {
              setBusy(!1);
            }
          }
        }, label = status?.mode === "remote" ? t("remoteTarget", { name: status.target?.name ?? t("host") }) : t("local");
        return supported ? React.createElement(
          React.Fragment,
          null,
          React.createElement("button", {
            type: "button",
            className: "xcodexRemoteModeButton",
            title: t("switchTarget"),
            "aria-label": t("switchTarget"),
            onClick: () => setOpen(!0)
          }, React.createElement("span", { "aria-hidden": !0 }, "\u25CE"), props.wide ? React.createElement("span", null, label) : null),
          open ? renderBodyPortal(portal, React.createElement(
            "div",
            { className: "xcodexRemoteBackdrop", role: "presentation", onMouseDown: (event) => {
              event.target === event.currentTarget && setOpen(!1);
            } },
            React.createElement(
              "section",
              {
                className: "xcodexRemoteDialog",
                role: "dialog",
                "aria-modal": !0,
                "aria-label": t("harnessTarget")
              },
              React.createElement(
                "div",
                { className: "xcodexRemoteHeader" },
                React.createElement("strong", null, t("harnessTarget")),
                React.createElement("button", { type: "button", onClick: () => setOpen(!1), "aria-label": t("close") }, "\xD7")
              ),
              React.createElement("button", {
                type: "button",
                disabled: busy || status?.mode === "local",
                onClick: () => void switchMode("local")
              }, t("thisMachineLocal")),
              React.createElement("div", { className: "xcodexRemoteDevices" }, devices.length === 0 ? React.createElement("p", null, t("noRemoteHosts")) : devices.map((device) => React.createElement("button", {
                type: "button",
                key: device.deviceId,
                disabled: busy || !device.online || status?.target?.deviceId === device.deviceId,
                onClick: () => void switchMode("remote", device.deviceId)
              }, `${device.name} \xB7 ${t(device.online ? "online" : "offline")}`))),
              React.createElement(RemoteProgressView, { progress, t }),
              status?.hostAuthorizationAvailable && status.host !== void 0 ? React.createElement(
                "div",
                { className: "xcodexRemoteHostAccount" },
                React.createElement("strong", null, t("thisMachineHost")),
                React.createElement("p", null, status.host.online ? status.host.account === void 0 ? t("connected") : t("connectedAs", { account: status.host.account }) : status.host.accountRequired ? t("hostSignInHint") : status.host.error === void 0 ? t("checkingHost") : t("hostUnavailable", { error: connectionErrorMessage(status.host.error, t) })),
                status.host.accountRequired ? React.createElement(
                  "div",
                  { className: "xcodexRemoteLogin" },
                  React.createElement(BrowserLogin, { control: props.control, t, hostOnly: !0, serverUrl: status.serverUrl, onComplete: refreshStatus })
                ) : null
              ) : null,
              error === void 0 ? null : React.createElement("p", { className: "xcodexRemoteError", role: "alert" }, error)
            )
          )) : null
        ) : null;
      }
      function apply(ctx) {
        if (window.__XCODEX_REMOTE_CLIENT_ACTIVE__) return;
        window.__XCODEX_REMOTE_CLIENT_ACTIVE__ = !0, readyPluginSessions(ctx.sessions), ctx.effect(() => () => {
          window.__XCODEX_REMOTE_CLIENT_ACTIVE__ = !1;
        }, "xcodex-remote: client singleton"), ctx.effect(() => () => {
          pluginRouteFetch !== void 0 && window.fetch === pluginRouteFetch && (window.fetch = originalPluginFetch);
        }, "xcodex-remote: plugin route fetch");
        let t = ctx.locale.bind(localeNamespace), openRemote = () => ctx.get("layout")?.selectPanel("xagent"), sidebarEntryStyle = "standard", sidebarEntryListeners = /* @__PURE__ */ new Set(), sidebarEntry = {
          read: () => sidebarEntryStyle,
          subscribe: (listener) => (sidebarEntryListeners.add(listener), () => {
            sidebarEntryListeners.delete(listener);
          }),
          publish: (style) => {
            if (style !== sidebarEntryStyle) {
              sidebarEntryStyle = style;
              for (let listener of sidebarEntryListeners) listener();
            }
          }
        }, controlRouteRetryAfter = 0, controlRouteBackoffIndex = 0, control = async (endpoint, payload = {}) => {
          if (endpoint === "status" && Date.now() < controlRouteRetryAfter)
            return controlRouteUnavailableStatus();
          let result;
          try {
            result = await ctx.connection.rpc.call(CONTROL_RPC_PREFIX, endpoint, payload), controlRouteRetryAfter = 0, controlRouteBackoffIndex = 0;
          } catch (reason2) {
            if (!isMissingControlRoute(reason2)) throw reason2;
            let delayMs = controlRouteBackoffStepsMs[Math.min(controlRouteBackoffIndex, controlRouteBackoffStepsMs.length - 1)];
            if (controlRouteBackoffIndex += 1, controlRouteRetryAfter = Date.now() + delayMs, endpoint === "status") return controlRouteUnavailableStatus();
            throw new ControlRouteUnavailableError(t("remoteControlUnavailable"));
          }
          return unwrapControlResult(result, t("remoteRequestFailed"));
        }, statusFeed = createStatusFeed({
          url: STATUS_STREAM_PATH.slice(1),
          readStatus: () => control("status"),
          onFallback: (reason2) => {
            console.warn("xcodex-remote: status event stream unavailable, polling status instead:", reason2);
          }
        });
        ctx.effect(() => () => statusFeed.close(), "xcodex-remote: status stream"), ctx.effect(() => {
          let unsubscribe = statusFeed.subscribe((status) => {
            document.documentElement.classList.toggle("xcodexRemoteBrowserUnavailable", status.mode === "remote");
          });
          return () => {
            unsubscribe(), document.documentElement.classList.remove("xcodexRemoteBrowserUnavailable");
          };
        }, "xcodex-remote: hide local browser entry in remote mode"), ctx.effect(() => subscribeRemoteRecovery(statusFeed, () => ctx.connection.reconnect?.()), "xcodex-remote: carrier recovery"), ctx.effect(() => {
          let disposed = !1, unsubscribeWorkspaces, unsubscribeSessions, selection, opening = !1, reconcile = () => {
            if (disposed || opening || selection === void 0) return;
            let pending = selection, workspaceSnapshot = ctx.workspaces.list.getSnapshot();
            if (!workspacesReady(workspaceSnapshot) || !workspaceSnapshot.items.some((workspace) => workspace.workspaceId === pending.workspaceId)) return;
            let sessionSnapshot = ctx.sessions.list.getSnapshot(), isVirtualBackend = pending.backend === "codex" || pending.backend === "cursor" || pending.backend === "antigravity" || pending.backend === "pi" || pending.backend === "opencode" || pending.backend === "claude" || pending.backend === "hermes";
            if (isVirtualBackend && pending.sessionId !== void 0 && sessionSnapshot.phase !== "ready") return;
            opening = !0, unsubscribeWorkspaces?.(), unsubscribeSessions?.(), unsubscribeWorkspaces = void 0, unsubscribeSessions = void 0;
            let navigation = ctx.get("uiWorkspace"), connectWorkspace = (workspaceId) => navigation !== void 0 ? navigation.connectWorkspace(workspaceId) : ctx.workspaces.connectWorkspace(workspaceId);
            (isVirtualBackend && pending.sessionId !== void 0 && sessionSnapshot.ids.includes(pending.sessionId) ? Promise.resolve(pending.sessionId) : connectWorkspace(pending.workspaceId)).then(async (sessionId) => {
              if (!disposed) {
                if (navigation !== void 0)
                  navigation.openSession(sessionId);
                else if (typeof ctx.workspaces.openSession == "function")
                  ctx.workspaces.openSession(sessionId);
                else if (typeof ctx.sessions.open == "function")
                  ctx.sessions.open(sessionId);
                else
                  throw new Error("No supported Session open API is available.");
                window.sessionStorage.removeItem(pendingWorkspaceSelectionKey), await control("workspace.selection.consume", pending).catch(() => {
                });
              }
            }).catch((reason2) => {
              disposed || console.warn("remote workspace selection failed:", reason2);
            });
          };
          return control("status").then((status) => {
            let pending = status.workspaceSelection ?? storedWorkspaceSelection();
            disposed || status.mode !== "remote" || pending === void 0 || status.target?.deviceId !== pending.targetDeviceId || (selection = pending, unsubscribeWorkspaces = ctx.workspaces.list.subscribe(reconcile), unsubscribeSessions = ctx.sessions.list.subscribe(reconcile), reconcile());
          }).catch(() => {
          }), () => {
            disposed = !0, unsubscribeWorkspaces?.(), unsubscribeSessions?.();
          };
        }, "xcodex-remote: resume selected workspace"), ctx.inject(["fileViewer"], (fileViewerContext) => {
          let viewer = fileViewerContext.get("fileViewer");
          viewer !== void 0 && fileViewerContext.effect(() => {
            let unregister, latestSaveAsAllowed = !1, latestSaveAsMaxBytes = REMOTE_FILE_SAVE_AS_MAX_BYTES, unsubscribe = statusFeed.subscribe((status) => {
              let supported = shouldUseRemoteFileViewer(status);
              latestSaveAsAllowed = shouldAllowRemoteFileSaveAs(status), latestSaveAsMaxBytes = remoteFileSaveAsMaxBytes(status), supported && unregister === void 0 ? unregister = viewer.registerContentProvider(createRemoteFileContentProvider(
                (endpoint, payload) => control(endpoint, payload),
                { saveAsAllowed: () => latestSaveAsAllowed, saveAsMaxBytes: () => latestSaveAsMaxBytes }
              )) : !supported && unregister !== void 0 && (unregister(), unregister = void 0, latestSaveAsAllowed = !1, latestSaveAsMaxBytes = REMOTE_FILE_SAVE_AS_MAX_BYTES);
            });
            return () => {
              unsubscribe(), unregister?.();
            };
          }, "xcodex-remote: remote file viewer provider");
        });
        let RemoteMentionIcon = (props) => React.createElement(
          "svg",
          {
            width: props.size ?? 18,
            height: props.size ?? 18,
            viewBox: "0 0 24 24",
            fill: "none",
            stroke: props.color ?? "currentColor",
            strokeWidth: 1.8,
            strokeLinecap: "round",
            strokeLinejoin: "round",
            "aria-hidden": !0,
            className: "xcodexRemoteComputerIcon"
          },
          React.createElement("rect", { x: 3, y: 4, width: 18, height: 13, rx: 2 }),
          React.createElement("path", { d: "M8 21h8M12 17v4" })
        );
        ctx.inject(["inputTriggers"], (inputContext) => {
          let hostCache = /* @__PURE__ */ new Map();
          inputContext.effect(() => {
            let inputTriggers = inputContext.inputTriggers, source = {
              trigger: "@",
              name: "\u4E3B\u673A",
              order: -20,
              showGroupTitle: !0,
              candidates: async (_session, request) => {
                if ((await control("settings.get").catch(() => {
                }))?.config?.remoteTools?.enabled === !1) return [];
                let devices = await control("devices").catch(() => []), query = request.query.trim().toLocaleLowerCase();
                return devices.filter((device) => device.online && (query === "" || `${device.name} ${device.deviceId}`.toLocaleLowerCase().includes(query))).map((device) => (hostCache.set(device.name, device), {
                  name: device.name,
                  label: device.name,
                  description: t("remoteHostMention", { platform: device.platform }),
                  icon: RemoteMentionIcon,
                  value: JSON.stringify({ deviceId: device.deviceId, label: device.name, platform: device.platform })
                }));
              },
              onPick: (pick) => {
                let host = JSON.parse(pick.candidate.value);
                return { text: `@${host.label} (Remote hostId=${JSON.stringify(host.deviceId)}) ` };
              }
            }, stopHostFileOpen = (event) => {
              let target = event.target instanceof Element ? event.target.closest('button,[role="button"],a') ?? event.target : void 0;
              if (!(target instanceof Element)) return;
              let text = target.textContent?.trim().replace(/^@/, "") ?? "", device = hostCache.get(text);
              if (!device) return;
              event.preventDefault(), event.stopImmediatePropagation();
              let invocation = `@${device.name}`, container = target;
              for (let depth = 0; depth < 20 && container !== null; depth += 1) {
                let candidate = container.textContent?.trim() ?? "";
                candidate.includes(device.name) && candidate.length > invocation.length && candidate.length < 4e3 && (invocation = candidate), container = container.parentElement;
              }
              window.dispatchEvent(new CustomEvent("xcodex-remote-host-reference", {
                detail: { label: device.name, platform: device.platform, deviceId: device.deviceId, invocation }
              }));
            };
            document.addEventListener("click", stopHostFileOpen, !0);
            let unregister = inputTriggers.registerSource(source);
            return () => {
              document.removeEventListener("click", stopHostFileOpen, !0), unregister();
            };
          }, "xcodex-remote: host mention source");
        }), ctx.effect(() => ctx.locale.register(localeNamespace, { zh, en }), "xcodex-remote: dictionaries"), ctx.effect(() => installStyle(clientModuleId), "xcodex-remote: client styles"), ctx.effect(() => installTerminalAvailabilityNotice(statusFeed, t), "xcodex-remote: terminal availability notice"), ctx.slots.inject("shell.overlay", () => ctx.slots.register({
          name: "shell.overlay",
          id: "xcodex-remote-global-context",
          order: 20,
          locale: localeNamespace,
          inject: () => ({ control, statusFeed, onSignIn: openRemote })
        }, RemoteSessionHeaderAction));
        let ChatActions = createChatActions(React, control, ctx.locale.getLocale().active === "zh");
        ctx.slots.inject("conversation.session.header.utilities", () => ctx.slots.register({
          name: "conversation.session.header.utilities",
          id: "xcodex-chat-actions",
          order: 30
        }, ChatActions));
        let managedUi = createManagedAgentUi(React, {
          sessions: ctx.sessions,
          workspaces: ctx.workspaces,
          chinese: ctx.locale.getLocale().active === "zh",
          call: async (endpoint, request) => control(endpoint.startsWith("managedAgent/") ? `managedAgent.${endpoint.slice(13).replace(/\//g, ".")}` : endpoint, request),
          open: (sessionId) => {
            let navigation = ctx.get("uiWorkspace");
            if (!navigation) throw new Error("Native conversation navigation is unavailable");
            navigation.openSession(sessionId);
          }
        }), managedModelResolver;
        ctx.inject(["modelDirectories"], (scope) => {
          let resolver = scope.get("modelDirectories");
          resolver && (managedModelResolver = resolver), resolver && scope.effect(() => installManagedModelDirectories({
            resolver,
            agentId: managedUi.agentId,
            sessions: ctx.sessions,
            call: (endpoint, payload) => control(endpoint, payload),
            subscribeReset: (listener) => ctx.on?.("connection/reset", listener) ?? (() => {
            })
          }), "xagent: native session model selectors");
        }), ctx.slots.inject("sidebar.session.row.leading", () => ctx.slots.register({
          name: "sidebar.session.row.leading",
          id: "xcodex-managed-agent-logo",
          order: -100
        }, managedUi.SessionLogo)), installManagedComposer(React, ctx, {
          isManaged: managedUi.isManaged,
          chinese: ctx.locale.getLocale().active === "zh",
          dependencies: {
            prompt: (payload) => control("session/prompt", { ...payload, mode: "queue" }),
            cancel: (sessionId) => control("session/cancel", { sessionId }),
            removeFromQueue: (sessionId, requestId) => control("session/updateQueue", { sessionId, itemId: requestId, action: { kind: "remove" } }),
            resumeQueue: (sessionId) => control("managedAgent.resumeQueue", { sessionId }),
            chatState: (sessionId) => control("managedAgent.chatState", { sessionId }),
            newRequestId: () => crypto.randomUUID(),
            imageLimits: managedUi.imageLimits,
            subscribeCapabilities: managedUi.subscribeCatalog,
            agentId: managedUi.agentId,
            modelDirectory: (sessionId) => managedModelResolver?.directoryFor(sessionId)
          }
        }), ctx.slots.inject("sidebar.footer.action", () => ctx.slots.register({
          name: "sidebar.footer.action",
          id: "xcodex-managed-agent-create",
          order: -30
        }, managedUi.NewSession));
        let chinese = ctx.locale.getLocale().active === "zh", XagentPanel = createXagentPanel(React, control, statusFeed, t, chinese);
        ctx.slots.inject("main", () => ctx.slots.register({ name: "main", key: "xagent" }, XagentPanel)), ctx.slots.inject("sidebar.panellist", () => ctx.slots.register({
          name: "sidebar.panellist",
          id: "xagent",
          order: -10,
          label: () => "Xagent"
        }, ({ size = 18 }) => React.createElement("img", {
          width: size,
          height: size,
          src: brandIcon,
          alt: "",
          style: { borderRadius: "20%" }
        })));
        let legacyPicker = () => React.createElement(RemoteWorkspaceAction, {
          wide: !0,
          control,
          statusFeed,
          subscribeOpen: () => () => {
          },
          sidebarEntry,
          preferredQrProvider: chinese ? "zhihu" : "github",
          t
        });
        ctx.slots.inject("plugins.row.config", () => ctx.slots.register({
          name: "plugins.row.config",
          key: "xagent#xcodex-remote",
          locale: localeNamespace,
          inject: () => ({
            control,
            statusFeed,
            onSignIn: openRemote,
            preferredQrProvider: ctx.locale.getLocale().active === "zh" ? "zhihu" : "github",
            legacyPicker
          })
        }, RemotePluginOptions)), ctx.slots.inject("plugins.bundle.config", () => ctx.slots.register({
          name: "plugins.bundle.config",
          key: "xagent",
          locale: localeNamespace,
          inject: () => ({
            control,
            statusFeed,
            onSignIn: openRemote,
            preferredQrProvider: ctx.locale.getLocale().active === "zh" ? "zhihu" : "github",
            legacyPicker
          })
        }, RemotePluginOptions)), ctx.slots.inject("plugins.detail.actions", () => ctx.slots.register({
          name: "plugins.detail.actions",
          id: "xcodex-remote-settings-link",
          order: 30,
          locale: localeNamespace,
          inject: () => ({})
        }, RemotePluginSettingsAction));
      }
      function pluginSubjectPackageName(subject) {
        if (typeof subject != "object" || subject === null) return;
        let pkg = subject.pkg;
        if (typeof pkg != "object" || pkg === null) return;
        let name = pkg.name;
        return typeof name == "string" ? name : void 0;
      }
      function isMissingControlRoute(reason2) {
        return reason2 instanceof Error && reason2.message.startsWith(`transport failure for ${CONTROL_RPC_PREFIX}/`) && (reason2.message.endsWith(": HTTP 404") || reason2.message.endsWith(": HTTP 405"));
      }
      return module.exports.apply = apply, module.exports.inject = inject, module.exports;
    }
  });
})();
