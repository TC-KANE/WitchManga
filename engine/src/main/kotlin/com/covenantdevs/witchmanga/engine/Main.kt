// SPDX-License-Identifier: GPL-3.0-only
package com.covenantdevs.witchmanga.engine

fun main() {
    val input = System.`in`.bufferedReader().readLine() ?: return
    println(Engine.handle(input))
}
