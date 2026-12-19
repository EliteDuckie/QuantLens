CXX      := g++
CXXFLAGS := -std=c++17 -O2 -Wall -Wextra -Wpedantic

ifeq ($(OS),Windows_NT)
    TARGET := quant_engine.exe
    RM     := rm -f
else
    TARGET := quant_engine
    RM     := rm -f
endif

.PHONY: all clean

all: $(TARGET)

$(TARGET): main.cpp
	$(CXX) $(CXXFLAGS) -o $@ $<

clean:
	$(RM) $(TARGET) *.o
