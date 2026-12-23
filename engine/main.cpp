#include <algorithm>
#include <chrono>
#include <cmath>
#ifndef __EMSCRIPTEN__
#include <cstdlib>
#include <fstream>
#endif
#include <iomanip>
#include <iostream>
#include <limits>
#include <optional>
#include <sstream>
#include <stdexcept>
#include <string>
#include <vector>
#ifdef __EMSCRIPTEN__
#include <emscripten/bind.h>
#endif

namespace quantlens {

struct Config {
    std::string input_path;
    int window = 20;
    double z_threshold = 2.5;
};

struct DataPoint {
    std::string timestamp;
    double value = 0.0;
};

struct SeriesPoint {
    std::string timestamp;
    double value = 0.0;
    std::optional<double> daily_return_pct;
    std::optional<double> rolling_mean;
    std::optional<double> upper_band;
    std::optional<double> lower_band;
    std::optional<double> z_score;
    bool is_anomaly = false;
};

struct SummaryStats {
    std::size_t count = 0;
    int window = 20;
    double z_threshold = 2.5;
    double mean = 0.0;
    double std_dev = 0.0;
    double min = 0.0;
    double max = 0.0;
    double max_drawdown_pct = 0.0;
    double regression_slope = 0.0;
    double regression_intercept = 0.0;
    std::size_t anomaly_count = 0;
};

struct AnalysisResult {
    SummaryStats summary;
    double execution_time_ms = 0.0;
    std::vector<SeriesPoint> series;
};

std::string trim(const std::string& s) {
    const std::string whitespace = " \t\r\n";
    const std::size_t start = s.find_first_not_of(whitespace);
    if (start == std::string::npos) {
        return "";
    }
    const std::size_t end = s.find_last_not_of(whitespace);
    return s.substr(start, end - start + 1);
}

std::string strip_quotes(const std::string& s) {
    if (s.size() >= 2 && ((s.front() == '"' && s.back() == '"') ||
                          (s.front() == '\'' && s.back() == '\''))) {
        return s.substr(1, s.size() - 2);
    }
    return s;
}

std::string json_escape(const std::string& s) {
    std::ostringstream oss;
    for (unsigned char c : s) {
        switch (c) {
            case '"':  oss << "\\\""; break;
            case '\\': oss << "\\\\"; break;
            case '\b': oss << "\\b";  break;
            case '\f': oss << "\\f";  break;
            case '\n': oss << "\\n";  break;
            case '\r': oss << "\\r";  break;
            case '\t': oss << "\\t";  break;
            default:
                if (c < 0x20) {
                    oss << "\\u"
                        << std::hex << std::setw(4) << std::setfill('0')
                        << static_cast<int>(c)
                        << std::dec;
                } else {
                    oss << static_cast<char>(c);
                }
        }
    }
    return oss.str();
}

std::string format_number(double value, int precision = 6) {
    if (!std::isfinite(value)) {
        return "null";
    }
    if (std::abs(value) < 1e-12) {
        value = 0.0;
    }
    std::ostringstream oss;
    oss << std::fixed << std::setprecision(precision) << value;
    return oss.str();
}

std::string format_optional(const std::optional<double>& opt, int precision = 6) {
    if (!opt.has_value()) {
        return "null";
    }
    return format_number(*opt, precision);
}

#ifndef __EMSCRIPTEN__
void print_usage(const char* program_name) {
    std::cerr << "Usage: " << program_name
              << " --input <path_to_csv> [--window <int, default 20>]"
              << " [--z-threshold <double, default 2.5>]\n";
}

bool parse_args(int argc, char* argv[], Config& config) {
    for (int i = 1; i < argc; ++i) {
        std::string arg = argv[i];
        if (arg == "-h" || arg == "--help") {
            print_usage(argv[0]);
            std::exit(0);
        } else if (arg == "--input") {
            if (i + 1 >= argc) {
                std::cerr << "Error: --input requires a file path.\n";
                return false;
            }
            config.input_path = argv[++i];
        } else if (arg == "--window") {
            if (i + 1 >= argc) {
                std::cerr << "Error: --window requires an integer value.\n";
                return false;
            }
            try {
                std::size_t pos = 0;
                std::string val = argv[++i];
                config.window = std::stoi(val, &pos);
                if (pos != val.size() || config.window < 2) {
                    std::cerr << "Error: --window must be an integer >= 2.\n";
                    return false;
                }
            } catch (const std::exception&) {
                std::cerr << "Error: invalid integer for --window.\n";
                return false;
            }
        } else if (arg == "--z-threshold") {
            if (i + 1 >= argc) {
                std::cerr << "Error: --z-threshold requires a numeric value.\n";
                return false;
            }
            try {
                std::size_t pos = 0;
                std::string val = argv[++i];
                config.z_threshold = std::stod(val, &pos);
                if (pos != val.size() || !std::isfinite(config.z_threshold) ||
                    config.z_threshold <= 0.0) {
                    std::cerr << "Error: --z-threshold must be a positive number.\n";
                    return false;
                }
            } catch (const std::exception&) {
                std::cerr << "Error: invalid number for --z-threshold.\n";
                return false;
            }
        } else {
            std::cerr << "Error: unknown argument '" << arg << "'.\n";
            return false;
        }
    }

    if (config.input_path.empty()) {
        std::cerr << "Error: --input <path_to_csv> is required.\n";
        return false;
    }
    return true;
}
#endif

std::vector<DataPoint> read_csv_stream(std::istream& file) {
    std::vector<DataPoint> points;
    std::string line;
    std::size_t line_number = 0;
    bool header_skipped = false;

    while (std::getline(file, line)) {
        ++line_number;

        // Strip UTF-8 BOM on the first line if present
        if (line_number == 1 && line.size() >= 3 &&
            static_cast<unsigned char>(line[0]) == 0xEF &&
            static_cast<unsigned char>(line[1]) == 0xBB &&
            static_cast<unsigned char>(line[2]) == 0xBF) {
            line.erase(0, 3);
        }

        std::string cleaned = trim(line);
        if (cleaned.empty()) {
            continue;
        }

        if (!header_skipped) {
            header_skipped = true;
            continue;
        }

        const std::size_t comma_pos = cleaned.find(',');
        if (comma_pos == std::string::npos) {
            throw std::runtime_error("Malformed CSV row at line " +
                                     std::to_string(line_number) +
                                     ": expected 'timestamp,value'");
        }

        std::string ts = strip_quotes(trim(cleaned.substr(0, comma_pos)));
        std::string val_str = strip_quotes(trim(cleaned.substr(comma_pos + 1)));

        if (ts.empty() || val_str.empty()) {
            throw std::runtime_error("Missing timestamp or value at line " +
                                     std::to_string(line_number));
        }

        double val = 0.0;
        try {
            std::size_t pos = 0;
            val = std::stod(val_str, &pos);
            if (pos != val_str.size() || !std::isfinite(val)) {
                throw std::invalid_argument("non-numeric or non-finite");
            }
        } catch (const std::exception&) {
            throw std::runtime_error("Invalid numeric value '" + val_str +
                                     "' at line " + std::to_string(line_number));
        }

        points.push_back(DataPoint{std::move(ts), val});
    }

    if (points.empty()) {
        throw std::runtime_error("Input CSV contains no data rows.");
    }

    return points;
}

#ifndef __EMSCRIPTEN__
std::vector<DataPoint> read_csv(const std::string& path) {
    std::ifstream file(path);
    if (!file.is_open()) {
        throw std::runtime_error("Failed to open input CSV file: " + path);
    }
    return read_csv_stream(file);
}
#endif

AnalysisResult analyze(const std::vector<DataPoint>& data, const Config& config) {
    AnalysisResult result;
    const std::size_t n = data.size();
    result.summary.count = n;
    result.summary.window = config.window;
    result.summary.z_threshold = config.z_threshold;

    // 1. Overall summary: mean, min, max, max drawdown (%)
    double sum = 0.0;
    double min_val = std::numeric_limits<double>::infinity();
    double max_val = -std::numeric_limits<double>::infinity();
    double running_peak = data[0].value;
    double max_drawdown_pct = 0.0;

    for (std::size_t i = 0; i < n; ++i) {
        const double v = data[i].value;
        sum += v;
        if (v < min_val) min_val = v;
        if (v > max_val) max_val = v;

        if (v > running_peak) {
            running_peak = v;
        } else if (running_peak > 0.0) {
            const double drawdown_pct = ((running_peak - v) / running_peak) * 100.0;
            if (drawdown_pct > max_drawdown_pct) {
                max_drawdown_pct = drawdown_pct;
            }
        }
    }

    const double mean = sum / static_cast<double>(n);
    result.summary.mean = mean;
    result.summary.min = min_val;
    result.summary.max = max_val;
    result.summary.max_drawdown_pct = max_drawdown_pct;

    // 2. Sample standard deviation and simple linear regression (y = slope * t + intercept)
    double sq_diff_sum = 0.0;
    const double t_mean = static_cast<double>(n - 1) / 2.0;
    double cov_ty = 0.0;
    double var_t = 0.0;

    for (std::size_t i = 0; i < n; ++i) {
        const double dy = data[i].value - mean;
        sq_diff_sum += dy * dy;

        const double dt = static_cast<double>(i) - t_mean;
        cov_ty += dt * dy;
        var_t += dt * dt;
    }

    if (n > 1) {
        result.summary.std_dev = std::sqrt(sq_diff_sum / static_cast<double>(n - 1));
        result.summary.regression_slope = cov_ty / var_t;
        result.summary.regression_intercept = mean - result.summary.regression_slope * t_mean;
    } else {
        result.summary.std_dev = 0.0;
        result.summary.regression_slope = 0.0;
        result.summary.regression_intercept = data[0].value;
    }

    // 3. Per-point series: daily % returns, rolling Bollinger Bands, Z-score & anomalies
    result.series.reserve(n);
    const std::size_t w = static_cast<std::size_t>(config.window);
    double rolling_sum = 0.0;
    std::size_t anomaly_count = 0;

    for (std::size_t i = 0; i < n; ++i) {
        SeriesPoint pt;
        pt.timestamp = data[i].timestamp;
        pt.value = data[i].value;

        if (i > 0 && std::abs(data[i - 1].value) > 1e-12) {
            pt.daily_return_pct =
                ((data[i].value - data[i - 1].value) / data[i - 1].value) * 100.0;
        }

        rolling_sum += data[i].value;
        if (i >= w) {
            rolling_sum -= data[i - w].value;
        }

        if (i + 1 >= w) {
            const double r_mean = rolling_sum / static_cast<double>(w);

            // Two-pass sample variance within the window for numerical stability
            double r_sq_diff = 0.0;
            const std::size_t start_idx = i + 1 - w;
            for (std::size_t j = start_idx; j <= i; ++j) {
                const double diff = data[j].value - r_mean;
                r_sq_diff += diff * diff;
            }
            const double r_std = std::sqrt(r_sq_diff / static_cast<double>(w - 1));

            pt.rolling_mean = r_mean;
            pt.upper_band = r_mean + 2.0 * r_std;
            pt.lower_band = r_mean - 2.0 * r_std;

            const double z = (r_std > 1e-12) ? ((data[i].value - r_mean) / r_std) : 0.0;
            pt.z_score = z;

            if (std::abs(z) >= config.z_threshold) {
                pt.is_anomaly = true;
                ++anomaly_count;
            }
        }

        result.series.push_back(std::move(pt));
    }

    result.summary.anomaly_count = anomaly_count;
    return result;
}

void write_series_point_json(std::ostream& out, const SeriesPoint& pt, const std::string& indent) {
    out << indent << "{\n"
        << indent << "  \"timestamp\": \"" << json_escape(pt.timestamp) << "\",\n"
        << indent << "  \"value\": " << format_number(pt.value) << ",\n"
        << indent << "  \"daily_return_pct\": " << format_optional(pt.daily_return_pct) << ",\n"
        << indent << "  \"rolling_mean\": " << format_optional(pt.rolling_mean) << ",\n"
        << indent << "  \"upper_band\": " << format_optional(pt.upper_band) << ",\n"
        << indent << "  \"lower_band\": " << format_optional(pt.lower_band) << ",\n"
        << indent << "  \"z_score\": " << format_optional(pt.z_score) << ",\n"
        << indent << "  \"is_anomaly\": " << (pt.is_anomaly ? "true" : "false") << "\n"
        << indent << "}";
}

void write_json(std::ostream& out, const AnalysisResult& result) {
    const auto& s = result.summary;

    out << "{\n"
        << "  \"summary\": {\n"
        << "    \"count\": " << s.count << ",\n"
        << "    \"window\": " << s.window << ",\n"
        << "    \"z_threshold\": " << format_number(s.z_threshold) << ",\n"
        << "    \"mean\": " << format_number(s.mean) << ",\n"
        << "    \"std_dev\": " << format_number(s.std_dev) << ",\n"
        << "    \"min\": " << format_number(s.min) << ",\n"
        << "    \"max\": " << format_number(s.max) << ",\n"
        << "    \"max_drawdown_pct\": " << format_number(s.max_drawdown_pct) << ",\n"
        << "    \"regression_slope\": " << format_number(s.regression_slope) << ",\n"
        << "    \"regression_intercept\": " << format_number(s.regression_intercept) << ",\n"
        << "    \"anomaly_count\": " << s.anomaly_count << "\n"
        << "  },\n"
        << "  \"execution_time_ms\": " << format_number(result.execution_time_ms, 4) << ",\n"
        << "  \"series\": [\n";

    for (std::size_t i = 0; i < result.series.size(); ++i) {
        write_series_point_json(out, result.series[i], "    ");
        if (i + 1 < result.series.size()) {
            out << ",";
        }
        out << "\n";
    }

    out << "  ],\n"
        << "  \"anomalies\": [\n";

    bool first_anomaly = true;
    for (const auto& pt : result.series) {
        if (!pt.is_anomaly) {
            continue;
        }
        if (!first_anomaly) {
            out << ",\n";
        }
        write_series_point_json(out, pt, "    ");
        first_anomaly = false;
    }
    if (!first_anomaly) {
        out << "\n";
    }

    out << "  ]\n"
        << "}\n";
}

std::string analyze_csv_string(const std::string& csv_content, int window, double z_threshold) {
    if (window < 2) {
        throw std::invalid_argument("Rolling window must be an integer >= 2.");
    }
    if (!std::isfinite(z_threshold) || z_threshold <= 0.0) {
        throw std::invalid_argument("Z-score threshold must be a positive number.");
    }

    Config config;
    config.window = window;
    config.z_threshold = z_threshold;

    const auto start_time = std::chrono::high_resolution_clock::now();

    std::istringstream iss(csv_content);
    const auto data = read_csv_stream(iss);
    auto result = analyze(data, config);

    const auto end_time = std::chrono::high_resolution_clock::now();
    result.execution_time_ms =
        std::chrono::duration<double, std::milli>(end_time - start_time).count();

    std::ostringstream out;
    write_json(out, result);
    return out.str();
}

}  // namespace quantlens

#ifdef __EMSCRIPTEN__
namespace {

std::string analyze_csv_wasm(const std::string& csv_content, int window, double z_threshold) {
    try {
        return quantlens::analyze_csv_string(csv_content, window, z_threshold);
    } catch (const std::exception& ex) {
        return std::string("{\"error\":\"") + quantlens::json_escape(ex.what()) + "\"}";
    }
}

}  // namespace

EMSCRIPTEN_BINDINGS(quantlens_engine) {
    emscripten::function("analyzeCsv", &analyze_csv_wasm);
}
#else
int main(int argc, char* argv[]) {
    quantlens::Config config;
    if (!quantlens::parse_args(argc, argv, config)) {
        quantlens::print_usage(argv[0]);
        return 1;
    }

    try {
        const auto start_time = std::chrono::high_resolution_clock::now();

        const auto data = quantlens::read_csv(config.input_path);
        auto result = quantlens::analyze(data, config);

        const auto end_time = std::chrono::high_resolution_clock::now();
        result.execution_time_ms =
            std::chrono::duration<double, std::milli>(end_time - start_time).count();

        quantlens::write_json(std::cout, result);
    } catch (const std::exception& ex) {
        std::cerr << "Error: " << ex.what() << "\n";
        return 1;
    }

    return 0;
}
#endif
