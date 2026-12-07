def main():
    while True:
        num=generateNumber()
        print('enter 1 to enjoy the game')
        print('enter 2 to stop playing')
        play=input('Enter the command:  ')
        if play == '1':
            print("Enter only 4 digit unique digits")
            game1(num)   
        else:
            print('thanks for playing dude ,hope the game is fun')
            break

def generateNumber():
    import random
    digits=random.sample("123456789",4)
    return int("".join(digits))

def prepare_number(num):
    tom = []
    jerry = []
    exp = 1
    ram = num
    while ram != 0:
        digit = ram % 10
        tom.append(digit)
        jerry.append(digit * exp)
        exp *= 10
        ram //= 10
    return tom, jerry

def game1(num):
    attempts=0
    tom,jerry=prepare_number(num)
    while True :
        user=input('enter the number: ')
        if len(user)!=4:
            print("Enter exactly 4 digits!")
            continue
        if not user.isdigit():
            print(" Enter numbers only!")
            continue
        if len(set(user)) != 4:
            print("All digits must be different!")
            continue
        user = int(user)
        if user==num :
              print(f'hurray!!! The number is correct and total attempts took is {attempts+1}')
              break
        else:
            attempts+=1
            count=0
            coun=0
            exp=1
            while user != 0:
                if user %10 in tom :
                    count +=1
                if (user %10)*exp in jerry:
                    coun +=1
                user=user//10
                exp*=10
            print(f'Correct digits: {count}')
            print(f'Correct positions: {coun}')

main()