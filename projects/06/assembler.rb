#!/usr/bin/env ruby
# frozen_string_literal: true

# Hack assembler — Nand2Tetris Project 6.
#
# Translates a Hack assembly file (.asm) into Hack machine code, printing
# one 16-bit binary instruction per line to STDOUT.
#
# Usage:
#   ruby assembler.rb path/to/Program.asm > Program.hack
#
# Implementation order that works well:
#   1. Parser: strip comments/whitespace, classify A_INSTRUCTION,
#      C_INSTRUCTION, and L_INSTRUCTION (labels like (LOOP)).
#   2. Code: the comp/dest/jump lookup tables from Chapter 6.
#   3. Symbol-less pass: translate Add.asm, MaxL.asm, RectL.asm.
#   4. Symbol table: predefined symbols (R0-R15, SP, LCL, ARG, THIS, THAT,
#      SCREEN, KBD), first pass collects labels, second pass allocates
#      variables from address 16.
#
# Examples:
#   @2       => 0000000000000010
#   D=A      => 1110110000010000
#   D=D+A    => 1110000010010000
#   M=D      => 1110001100001000
#   0;JMP    => 1110101010000111

class HackAssembler
  # @param source [String] the full text of a .asm file
  def initialize(source)
    @source = source
    raise NotImplementedError, "HackAssembler#initialize: parse or store the source"
  end

  # @return [String] one 16-character binary string per instruction,
  #   joined with newlines (no trailing blank lines required)
  def assemble
    raise NotImplementedError, "HackAssembler#assemble"
  end
end

if $PROGRAM_NAME == __FILE__
  abort "usage: ruby assembler.rb Program.asm" if ARGV.empty?
  puts HackAssembler.new(File.read(ARGV[0])).assemble
end
