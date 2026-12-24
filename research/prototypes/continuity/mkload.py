import sys
for i in range(1,3001):
    print(f"\x1b[3{i%7+1}m{i:05d}\x1b[0m 中文宽字符与 ASCII 混排 line {i} "+("长行折行测试 abc " * (8 if i%50==0 else 1)))
print("LOAD DONE")
